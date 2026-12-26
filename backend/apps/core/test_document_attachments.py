import io
import tempfile
import zipfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from apps.common.testing import ApiTestCase


class DocumentAttachmentsTests(ApiTestCase):
    def test_planning_documents_round_trip_as_private_downloads(self):
        client = self.register()
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as archive:
            archive.writestr("[Content_Types].xml", "<Types/>")
            archive.writestr("word/document.xml", "<document/>")
        with tempfile.TemporaryDirectory() as folder, override_settings(MEDIA_ROOT=folder):
            for name, body in [("document.pdf", b"%PDF-1.4\n%%EOF"), ("document.docx", buffer.getvalue())]:
                with self.subTest(name=name):
                    upload = client.post("/api/v1/files", {
                        "file": SimpleUploadedFile(name, body), "module": "planning",
                    }, format="multipart")
                    self.assertEqual(upload.status_code, 201, upload.content)
                    response = client.get("/api/v1/files/" + upload.json()["id"])
                    try:
                        self.assertEqual(response.status_code, 200)
                        self.assertEqual(response["Content-Disposition"], f'attachment; filename="{name}"')
                        self.assertEqual(response["Content-Type"], "application/octet-stream")
                        self.assertEqual(b"".join(response.streaming_content), body)
                    finally:
                        response.close()
            invalid = client.post("/api/v1/files", {
                "file": SimpleUploadedFile("fake.pdf", b"not a PDF"), "module": "planning",
            }, format="multipart")
            self.assertEqual(invalid.status_code, 400, invalid.content)
