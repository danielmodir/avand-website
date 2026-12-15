from django.http import JsonResponse
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from . import public_widgets


class PublicWidgets(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, kind):
        try:
            if kind == "market":
                result = public_widgets.market()
            else:
                result = public_widgets.weather(request.query_params.get("lat"), request.query_params.get("lon"))
        except ValueError as exc:
            status = 400 if str(exc) == "invalid_coordinates" else 503
            response = JsonResponse({"error": "invalid_coordinates" if status == 400 else "public_data_unavailable"}, status=status)
        else:
            response = JsonResponse(result)
        # Weather is tied to the requested area: do not put it in shared HTTP caches.
        response["Cache-Control"] = "public, max-age=60" if kind == "market" and response.status_code == 200 else "no-store"
        return response
