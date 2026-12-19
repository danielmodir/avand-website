from django.http import HttpResponse
from django.middleware.gzip import GZipMiddleware
from django.test import RequestFactory, SimpleTestCase, override_settings
from .middleware import CorsMiddleware


@override_settings(CORS_ALLOWED_ORIGINS=['https://app.example'])
class ResponsePerformanceTests(SimpleTestCase):
    def response(self, public=False):
        def view(request):
            response = HttpResponse('reference-or-private-content ' * 200)
            if public:
                response['Cache-Control'] = 'public, max-age=3600'
            return response
        request = RequestFactory().get('/api/v1/test', HTTP_ORIGIN='https://app.example', HTTP_ACCEPT_ENCODING='gzip')
        return GZipMiddleware(CorsMiddleware(view))(request)

    def test_compression_preserves_cors_and_private_no_store(self):
        response = self.response()
        self.assertEqual(response['Content-Encoding'], 'gzip')
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertEqual(set(response['Vary'].split(', ')), {'Origin', 'Accept-Encoding'})
        self.assertEqual(response['Access-Control-Allow-Origin'], 'https://app.example')

    def test_public_reference_cache_remains_public(self):
        response = self.response(public=True)
        self.assertEqual(response['Cache-Control'], 'public, max-age=3600')
        self.assertEqual(response['Content-Encoding'], 'gzip')
