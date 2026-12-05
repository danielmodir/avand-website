"""Authenticated email changes: only a target-bound, owner-bound OTP swaps identity."""
import hmac
import secrets
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.exceptions import ApiError
from .models import AuthSession, AuthToken, EmailOutbox, User
from .serializers import EmailSerializer, ProfileSerializer
from .services.accounts import CODE_LIFETIME, CODE_TRIES, _code_hash, _lang, clean_code, revoke_all_sessions
from .services.email import queue_email


def target_email(request):
    serializer = EmailSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data['email'].strip().lower()


class EmailChangeRequestView(APIView):
    throttle_scope = 'password_reset'

    def post(self, request):
        email = target_email(request)
        with transaction.atomic():
            owner = User.objects.select_for_update().get(pk=request.user.pk)
            if email == owner.email:
                raise ApiError('email_unchanged')
            if User.objects.filter(email__iexact=email).exclude(pk=owner.pk).exists():
                raise ApiError('email_taken',409)
            if AuthToken.objects.filter(user=owner,purpose=AuthToken.Purpose.CHANGE_EMAIL,
                                        created_at__gt=timezone.now()-timedelta(seconds=60)).exists():
                raise ApiError('throttled',429)
            code = f'{secrets.randbelow(1_000_000):06d}'
            AuthToken.objects.filter(user=owner,purpose=AuthToken.Purpose.CHANGE_EMAIL).delete()
            AuthToken.objects.create(user=owner,purpose=AuthToken.Purpose.CHANGE_EMAIL,new_email=email,
                                     token_hash=_code_hash(owner.pk,'change_email|'+email,code),
                                     expires_at=timezone.now()+CODE_LIFETIME)
            queue_email(owner,EmailOutbox.Template.CHANGE_EMAIL,_lang(owner),{'code':code},to_email=email)
        return Response({'sent':True})


class EmailChangeConfirmView(APIView):
    throttle_scope = 'login'

    def post(self, request):
        email, code = target_email(request), clean_code(request.data.get('code'))
        error = None
        with transaction.atomic():
            owner = User.objects.select_for_update().get(pk=request.user.pk)
            token = AuthToken.objects.select_for_update().filter(
                user=owner,purpose=AuthToken.Purpose.CHANGE_EMAIL,used_at__isnull=True).first()
            if token is None or token.expires_at <= timezone.now() or token.attempts >= CODE_TRIES:
                error = ApiError('code_expired')
            elif token.new_email != email or len(code) != 6 or not hmac.compare_digest(
                    token.token_hash,_code_hash(owner.pk,'change_email|'+email,code)):
                token.attempts += 1
                token.save(update_fields=['attempts'])
                error = ApiError('code_expired' if token.attempts >= CODE_TRIES else 'invalid_code')
            elif User.objects.filter(email__iexact=email).exclude(pk=owner.pk).exists():
                error = ApiError('email_taken',409)
            else:
                try:
                    with transaction.atomic():
                        owner.email, owner.email_verified_at = email, timezone.now()
                        owner.save(update_fields=['email','email_verified_at','updated_at'])
                except IntegrityError:
                    error = ApiError('email_taken',409)
                else:
                    token.used_at = timezone.now()
                    token.save(update_fields=['used_at'])
                    # Previously mailed reset/verify secrets must not survive an identity change.
                    AuthToken.objects.filter(user=owner,purpose__in=[AuthToken.Purpose.RESET_CODE,
                        AuthToken.Purpose.RESET_PASSWORD,AuthToken.Purpose.VERIFY_CODE,AuthToken.Purpose.VERIFY_EMAIL]).delete()
                    revoke_all_sessions(owner,AuthSession.RevokeReason.LOGOUT_ALL,except_session=request.auth)
        # Raise outside atomic so wrong-code attempt counts persist.
        if error:
            raise error
        return Response(ProfileSerializer(owner.profile).data)
