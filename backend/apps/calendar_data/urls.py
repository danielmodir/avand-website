from django.urls import path

from . import views
from .public_widget_views import PublicWidgets

urlpatterns = [
    path("public/market", PublicWidgets.as_view(), {"kind": "market"}),
    path("public/weather", PublicWidgets.as_view(), {"kind": "weather"}),
    path("calendar/occasions", views.OccasionsView.as_view()),
    path("calendar/hijri-months", views.HijriMonthsView.as_view()),
    path("calendar/day", views.DayView.as_view()),
]
