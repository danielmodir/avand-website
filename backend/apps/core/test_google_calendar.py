from datetime import timedelta
from unittest.mock import Mock, patch
import requests
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from apps.common.testing import ApiTestCase
from . import google_calendar as gc
from .models import GoogleCalendarConnection as Connection, User


@override_settings(GOOGLE_WEB_CLIENT_ID='client', GOOGLE_WEB_CLIENT_SECRET='secret',
                   GOOGLE_REDIRECT_URI='https://testserver/api/v1/auth/google/callback',
                   GOOGLE_CALENDAR_REDIRECT_URI='https://testserver/api/v1/integrations/google-calendar/callback',
                   FRONTEND_URL='https://testserver/demo/')
class GoogleCalendarTests(ApiTestCase):
    base = '/api/v1/integrations/google-calendar'

    def setUp(self):
        self.client = self.register()
        self.uid = User.objects.get().id

    def connected(self):
        return Connection.objects.create(user_id=self.uid, generation='generation',
                                         token_enc=gc.seal('private-refresh', self.uid))

    def test_auth_owner_isolation_and_encrypted_tokens(self):
        self.connected()
        self.assertNotIn(b'private-refresh', bytes(Connection.objects.get().token_enc))
        self.assertEqual(APIClient().get(self.base).status_code, 401)
        other = self.register('other@example.com')
        self.assertFalse(other.get(self.base).json()['connected'])
        other.delete(self.base)
        self.assertTrue(self.client.get(self.base).json()['connected'])
        self.assertNotIn('private-refresh', self.client.get(self.base).content.decode())
        self.assertEqual(self.client.get(self.base)['Cache-Control'], 'no-store')

    def test_callback_state_scope_replay_and_disconnect_invalidate_flow(self):
        started = self.client.post(self.base + '/connect', {}, format='json')
        from urllib.parse import urlsplit, parse_qs
        params = parse_qs(urlsplit(started.json()['url']).query)
        self.assertEqual(params['scope'], [gc.SCOPE])
        self.assertEqual(params['access_type'], ['offline'])
        self.assertEqual(self.client.get(self.base + '/callback?state=wrong&code=x').status_code, 400)
        with patch.object(gc, 'token_request', return_value={'refresh_token':'private-refresh','scope':gc.SCOPE}):
            response = self.client.get(self.base + '/callback', {'state':params['state'][0], 'code':'x'})
        self.assertIn('#google_calendar=connected', response['Location'])
        self.assertTrue(self.client.get(self.base).json()['connected'])
        self.assertEqual(self.client.get(self.base + '/callback', {'state':params['state'][0],'code':'x'}).status_code, 400)
        started = self.client.post(self.base + '/connect', {}, format='json')
        flow = parse_qs(urlsplit(started.json()['url']).query)['state'][0]
        self.client.delete(self.base)
        with patch.object(gc, 'token_request') as exchange:
            self.assertEqual(self.client.get(self.base + '/callback', {'state':flow,'code':'x'}).status_code, 400)
            exchange.assert_not_called()

    def test_declined_scope_does_not_connect(self):
        from urllib.parse import urlsplit, parse_qs
        response = self.client.post(self.base + '/connect', {}, format='json')
        flow = parse_qs(urlsplit(response.json()['url']).query)['state'][0]
        with patch.object(gc, 'token_request', return_value={'refresh_token':'x','scope':'openid'}):
            response = self.client.get(self.base + '/callback', {'state':flow,'code':'x'})
        self.assertIn('google_calendar_failed', response['Location'])
        self.assertFalse(self.client.get(self.base).json()['connected'])

    def test_paginated_snapshot_updates_deletes_and_preserves_on_partial_failure(self):
        self.connected()
        event = {'id':'repeat-instance','summary':'First','start':{'date':'2026-12-15'},'end':{'date':'2026-12-17'}}
        def response(data):
            return Mock(raise_for_status=lambda:None, json=lambda:data)
        with patch.object(gc, 'token_request', return_value={'access_token':'access'}), patch.object(gc.requests, 'get', side_effect=[
            response({'items':[event], 'nextPageToken':'page2'}), response({'items':[event,dict(event,id='deleted',status='cancelled')]})]) as get:
            gc.sync(self.uid)
        self.assertEqual(get.call_count,2)
        self.assertEqual(get.call_args.kwargs['params']['pageToken'],'page2')
        state = self.client.get(self.base).json()
        self.assertEqual(len(state['events']),1)
        self.assertEqual(state['events'][0]['endDate'],'2026-12-16')
        self.assertEqual(state['events'][0]['externalSource'],'google')
        self.assertNotIn(b'First', bytes(Connection.objects.get().events_enc))
        Connection.objects.update(synced_at=timezone.now()-timedelta(hours=1))
        with patch.object(gc, 'token_request', return_value={'access_token':'access'}), patch.object(gc.requests, 'get', side_effect=[
            response({'items':[dict(event,summary='Changed')], 'nextPageToken':'page2'}), requests.Timeout()]):
            gc.sync(self.uid)
        self.assertEqual(self.client.get(self.base).json()['events'][0]['title'],'First')
        Connection.objects.update(sync_until=None)
        with patch.object(gc, 'token_request', return_value={'access_token':'access'}), patch.object(gc.requests, 'get', return_value=response({'items':[]})):
            gc.sync(self.uid)
        self.assertEqual(self.client.get(self.base).json()['events'],[])

    def test_disconnect_during_sync_cannot_restore_connection(self):
        self.connected()
        def exchange(data):
            Connection.objects.filter(user_id=self.uid).delete()
            return {'access_token':'access'}
        with patch.object(gc, 'token_request', side_effect=exchange), patch.object(gc.requests,'get',return_value=Mock(raise_for_status=lambda:None,json=lambda:{'items':[]})):
            gc.sync(self.uid)
        self.assertFalse(Connection.objects.exists())

    def test_manual_sync_refreshes_recent_data_but_is_bounded(self):
        self.connected()
        Connection.objects.update(synced_at=timezone.now()-timedelta(seconds=120))
        with patch.object(gc, 'token_request', return_value={'access_token':'access'}) as exchange, patch.object(gc.requests,'get',return_value=Mock(raise_for_status=lambda:None,json=lambda:{'items':[]})):
            gc.sync(self.uid)
            exchange.assert_not_called()
            self.assertEqual(self.client.post(self.base+'/sync').status_code,200)
            self.assertEqual(exchange.call_count,1)
            self.assertEqual(self.client.post(self.base+'/sync').status_code,200)
            self.assertEqual(exchange.call_count,1)

    def test_timed_event_converts_to_tehran_and_rejects_missing_dates(self):
        row = gc.event_row({'id':'timed','start':{'dateTime':'2026-12-15T22:00:00Z'},'end':{'dateTime':'2026-12-15T23:00:00Z'}})
        self.assertEqual((row['date'],row['startTime'],row['endTime']),('2026-12-16','01:30','02:30'))
        self.assertIsNone(gc.event_row({'id':'bad','start':{},'end':{}}))
