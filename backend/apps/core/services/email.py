"""Outgoing email: queued in EmailOutbox, sent by `manage.py send_emails`."""
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from ..models import EmailOutbox

SUBJECTS = {
    "verify_email": {"fa": "تأیید ایمیل توجیبی", "en": "Confirm your Toojibee email"},
    "reset_password": {"fa": "بازیابی رمز توجیبی", "en": "Reset your Toojibee password"},
    "change_email": {"fa": "تأیید ایمیل جدید", "en": "Confirm your new email"},
    "account_deletion_scheduled": {"fa": "حذف حساب توجیبی", "en": "Your Toojibee account will be deleted"},
    "account_deleted": {"fa": "حساب توجیبی حذف شد", "en": "Your Toojibee account was deleted"},
    "support_reply": {"fa": "پاسخ تیم توجیبی به پیامت", "en": "Toojibee replied to your message"},
}

BODIES = {
    # One-time codes (6 digits, 10 minutes) typed into the app.
    "verify_email": {
        "fa": "سلام! برای تأیید ایمیلت این کد رو تو توجیبی وارد کن:\n\n{code}\n\nاین کد فقط یک بار و تا ۱۰ دقیقه کار می‌کنه.",
        "en": "Hi! Enter this code in Toojibee to confirm your email:\n\n{code}\n\nIt works once, for 10 minutes.",
    },
    "reset_password": {
        "fa": "سلام! برای انتخاب رمز جدید این کد رو تو توجیبی وارد کن:\n\n{code}\n\nاین کد فقط یک بار و تا ۱۰ دقیقه کار می‌کنه. اگه درخواست نداده بودی، این ایمیل رو نادیده بگیر.",
        "en": "Hi! Enter this code in Toojibee to choose a new password:\n\n{code}\n\nIt works once, for 10 minutes. If you didn't ask for this, ignore this email.",
    },
    "change_email": {
        "fa": "برای تأیید ایمیل جدیدت این کد رو تو توجیبی وارد کن:\n\n{code}\n\nاین کد یک بار و تا ۱۰ دقیقه کار می‌کنه.",
        "en": "Enter this code in Toojibee to confirm your new email:\n\n{code}\n\nIt works once, for 10 minutes.",
    },
    "account_deletion_scheduled": {
        "fa": "حسابت در تاریخ {purge_on} برای همیشه حذف می‌شه. تا اون روز با ورود دوباره می‌تونی منصرف بشی.",
        "en": "Your account will be permanently deleted on {purge_on}. Sign in before then to cancel.",
    },
    "account_deleted": {
        "fa": "حساب و داده‌های وابسته‌ات از سامانهٔ فعال توجیبی حذف شد. این پیام حذف فوری نسخه‌های پشتیبان یا نسخه‌های دریافت‌شده توسط دیگران را تضمین نمی‌کند.",
        "en": "Your account and its associated data were deleted from Toojibee’s active system. This does not guarantee immediate deletion of backups or copies received by other people.",
    },
    "support_reply": {
        "fa": "سلام! تیم توجیبی به پیامت جواب داد:\n\n{reply}\n\n— — —\nپیام تو:\n{question}\n\nاین جواب تو برنامه هم، بخش «ارتباط با ما»، هست.",
        "en": "Hi! The Toojibee team replied to your message:\n\n{reply}\n\n— — —\nYour message:\n{question}\n\nYou can also read it in the app, under \"Contact us\".",
    },
}

MAX_ATTEMPTS = 6


def queue_email(user, template, lang, payload=None, *, to_email=None):
    item = EmailOutbox.objects.create(user=user, to_email=to_email or user.email, template=template, lang=lang, payload=payload or {})
    if getattr(settings, "EMAIL_SEND_ON_QUEUE", False):
        # Local mode: deliver right away (printed to the console) instead
        # of waiting for the send_emails job.
        transaction.on_commit(send_pending)
    return item


def render(item):
    lang = item.lang if item.lang in ("fa", "en") else "fa"
    return SUBJECTS[item.template][lang], BODIES[item.template][lang].format(**(item.payload or {}))


def send_pending(limit=100):
    """Sends due emails with exponential backoff. Returns (sent, failed)."""
    sent = failed = 0
    now = timezone.now()
    ids = list(
        EmailOutbox.objects.filter(status=EmailOutbox.Status.PENDING, next_attempt_at__lte=now)
        .order_by("next_attempt_at").values_list("id", flat=True)[:limit]
    )
    for item_id in ids:
        with transaction.atomic():
            item = EmailOutbox.objects.select_for_update(skip_locked=True).filter(id=item_id, status=EmailOutbox.Status.PENDING).first()
            if item is None:
                continue
            item.status = EmailOutbox.Status.SENDING
            item.attempts += 1
            item.save(update_fields=["status", "attempts"])
        try:
            subject, body = render(item)
            delivered=send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [item.to_email])
            if delivered != 1:
                raise RuntimeError("Email backend did not accept the message")
        except Exception as exc:  # noqa: BLE001 - any delivery error is retried
            item.last_error = str(exc)[:500]
            if item.attempts >= MAX_ATTEMPTS:
                item.status = EmailOutbox.Status.FAILED
                item.payload = None
            else:
                item.status = EmailOutbox.Status.PENDING
                item.next_attempt_at = timezone.now() + timedelta(minutes=2 ** item.attempts)
            item.save(update_fields=["status", "last_error", "next_attempt_at", "payload"])
            failed += 1
        else:
            item.status = EmailOutbox.Status.SENT
            item.sent_at = timezone.now()
            item.payload = None  # drop the one-time link
            item.save(update_fields=["status", "sent_at", "payload"])
            sent += 1
    return sent, failed
