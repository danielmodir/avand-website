"""Read-only primary calendar. No provider credentials or events in personal sync."""
import base64
import hashlib
import json
import os
import secrets
from datetime import datetime, timedelta
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

import requests
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from django.conf import settings
from django.core import signing
from django.http import HttpResponseRedirect
from django.db.models import Q
from django.utils import timezone
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError
from .models import GoogleCalendarConnection as Connection
from .google_oauth import _configured, AUTHORIZE_URL, TOKEN_URL

SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly'
COOKIE = 'tj_gcal_flow'


def configured():
    return _configured() and settings.GOOGLE_CALENDAR_REDIRECT_URI.startswith('https://')


def seal(value, uid):
    nonce = os.urandom(12)
    box = AESGCM(hashlib.sha256(('toojibee-google-calendar:' + settings.SECRET_KEY).encode()).digest())
    return nonce + box.encrypt(nonce, json.dumps(value).encode(), str(uid).encode())


def unseal(blob, uid):
    if not blob:
        return None
    blob = bytes(blob)
    box = AESGCM(hashlib.sha256(('toojibee-google-calendar:' + settings.SECRET_KEY).encode()).digest())
    try:
        return json.loads(box.decrypt(blob[:12], blob[12:], str(uid).encode()))
    except (InvalidTag, ValueError):
        return None


def state(uid):
    row = Connection.objects.filter(user_id=uid).first()
    return dict(enabled=configured(), connected=bool(row and row.token_enc),
                synced_at=row.synced_at if row else None, error=row.error_code if row else '',
                events=(unseal(row.events_enc, uid) or []) if row else [])


def private(response):
    response['Cache-Control'] = 'no-store'
    response['Referrer-Policy'] = 'no-referrer'
    return response


class CalendarView(APIView):
    def get(self, request):
        return private(Response(state(request.user.id)))

    def delete(self, request):
        Connection.objects.filter(user=request.user).delete()
        return private(Response(state(request.user.id)))


class ConnectView(APIView):
    throttle_scope = 'login'

    def post(self, request):
        if not configured():
            raise ApiError('google_calendar_disabled', 503)
        flow, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        generation = hashlib.sha256(flow.encode()).hexdigest()
        Connection.objects.update_or_create(user=request.user, defaults=dict(
            generation=generation, token_enc=b'', events_enc=b'', synced_at=None, sync_until=None, error_code=''))
        params = dict(client_id=settings.GOOGLE_WEB_CLIENT_ID, redirect_uri=settings.GOOGLE_CALENDAR_REDIRECT_URI,
                      response_type='code', scope=SCOPE, access_type='offline', prompt='consent select_account',
                      state=flow, code_challenge_method='S256',
                      code_challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('='))
        response = private(Response(dict(url=AUTHORIZE_URL + '?' + urlencode(params))))
        response.set_signed_cookie(COOKIE, '|'.join([str(request.user.id), flow, verifier]), salt=COOKIE,
                                   max_age=600, httponly=True, secure=True, samesite='Lax',
                                   path=urlsplit(settings.GOOGLE_CALENDAR_REDIRECT_URI).path)
        return response


class CallbackView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = 'login'

    def get(self, request):
        try:
            uid, flow, verifier = request.get_signed_cookie(COOKIE, salt=COOKIE, max_age=600).split('|')
        except (KeyError, signing.BadSignature, ValueError):
            raise ApiError('invalid_state')
        if not secrets.compare_digest(flow, request.query_params.get('state', '')):
            raise ApiError('invalid_state')
        generation = hashlib.sha256(flow.encode()).hexdigest()
        query = Connection.objects.filter(user_id=uid, generation=generation, token_enc=b'', user__status='active')
        if not query.exists():
            raise ApiError('invalid_state')
        result = 'google_calendar_cancelled'
        if not request.query_params.get('error') and request.query_params.get('code'):
            try:
                tokens = token_request(dict(code=request.query_params['code'], code_verifier=verifier,
                                            redirect_uri=settings.GOOGLE_CALENDAR_REDIRECT_URI, grant_type='authorization_code'))
                if not tokens.get('refresh_token') or SCOPE not in tokens.get('scope', '').split():
                    raise ValueError('permission')
                result = 'connected' if query.update(token_enc=seal(tokens['refresh_token'], uid)) == 1 else 'google_calendar_failed'
            except (requests.RequestException, ValueError, KeyError):
                result = 'google_calendar_failed'
        response = private(HttpResponseRedirect(settings.FRONTEND_URL + '#google_calendar=' + result))
        response.delete_cookie(COOKIE, path=urlsplit(settings.GOOGLE_CALENDAR_REDIRECT_URI).path)
        return response


def token_request(data):
    response = requests.post(TOKEN_URL, data=dict(data, client_id=settings.GOOGLE_WEB_CLIENT_ID,
                                                client_secret=settings.GOOGLE_WEB_CLIENT_SECRET), timeout=10)
    response.raise_for_status()
    return response.json()


def event_row(event):
    if event.get('status') == 'cancelled' or not isinstance(event.get('id'), str):
        return None
    try:
        all_day = 'date' in event['start']
        field = 'date' if all_day else 'dateTime'
        start = datetime.fromisoformat(event['start'][field].replace('Z', '+00:00'))
        end = datetime.fromisoformat(event['end'][field].replace('Z', '+00:00'))
        if all_day:
            end -= timedelta(days=1)
        else:
            if start.tzinfo is None or end.tzinfo is None:
                return None
            start, end = start.astimezone(ZoneInfo('Asia/Tehran')), end.astimezone(ZoneInfo('Asia/Tehran'))
    except (KeyError, TypeError, ValueError):
        return None
    return dict(id='gcal-' + hashlib.sha256(event['id'].encode()).hexdigest(), externalSource='google',
                title=str(event.get('summary', 'Google Calendar'))[:300], description=str(event.get('description', ''))[:10000],
                date=start.date().isoformat(), endDate=end.date().isoformat(), timeMode='range',
                startTime=None if all_day else start.strftime('%H:%M'), endTime=None if all_day else end.strftime('%H:%M'),
                location=str(event.get('location', ''))[:500], recurrence=dict(mode=None), notification=dict(type=None),
                showInPlanning=True, showInOccasions=True)


def sync(uid, force=False):
    row = Connection.objects.filter(user_id=uid, user__status='active').first()
    now = timezone.now()
    if not row or not row.token_enc or (row.synced_at and row.synced_at > now - timedelta(seconds=60 if force else 900)):
        return
    query = Connection.objects.filter(user_id=uid, generation=row.generation)
    if query.filter(Q(sync_until__isnull=True) | Q(sync_until__lt=now)).update(sync_until=now + timedelta(minutes=6)) != 1:
        return
    try:
        tokens = token_request(dict(refresh_token=unseal(row.token_enc, uid), grant_type='refresh_token'))
        params = dict(singleEvents='true', showDeleted='false', maxResults=2500,
                      timeMin=(now - timedelta(days=30)).isoformat(), timeMax=(now + timedelta(days=365)).isoformat())
        events = {}
        for page in range(20):
            response = requests.get('https://www.googleapis.com/calendar/v3/calendars/primary/events', params=params,
                                    headers={'Authorization': 'Bearer ' + tokens['access_token']}, timeout=15)
            response.raise_for_status()
            data = response.json()
            for event in data.get('items', []):
                result = event_row(event)
                if result:
                    events[result['id']] = result
                if len(events) > 5000:
                    raise ValueError('google_calendar_limit')
            if not data.get('nextPageToken'):
                break
            params['pageToken'] = data['nextPageToken']
        else:
            raise ValueError('google_calendar_limit')
        snapshot = list(events.values())
        if len(json.dumps(snapshot).encode()) > 3 * 1024 * 1024:
            raise ValueError('google_calendar_limit')
        query.update(events_enc=seal(snapshot, uid), synced_at=timezone.now(), sync_until=None, error_code='')
    except (requests.RequestException, ValueError, KeyError, TypeError):
        query.update(sync_until=timezone.now() + timedelta(minutes=5), error_code='google_calendar_failed')


class SyncView(APIView):
    def post(self, request):
        sync(request.user.id, force=True)
        return private(Response(state(request.user.id)))
