import io
import tempfile
import zipfile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from apps.common.testing import ApiTestCase
from apps.common.exceptions import ApiError
from .services.files import store_image, file_path


class DocumentAttachmentsTests(ApiTestCase):
    def test_pdf_and_office_are_preserved_and_fake_documents_rejected(self):
        client = self.register()
        from .models import User
        owner = User.objects.get(email='user@example.com')
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, 'w') as archive:
            archive.writestr('[Content_Types].xml', '<Types/>')
            archive.writestr('word/document.xml', '<document/>')
        with tempfile.TemporaryDirectory() as folder, override_settings(MEDIA_ROOT=folder):
            for name, body in [('document.pdf', b'%PDF-1.4\n%%EOF'), ('document.docx', buffer.getvalue())]:
                row = store_image(owner, SimpleUploadedFile(name, body), 'planning')
                self.assertEqual(file_path(row).read_bytes(), body)
                self.assertEqual(row.original_name, name)
                response = client.get('/api/v1/files/' + str(row.id))
                self.assertEqual(response.status_code, 200)
                self.assertIn('attachment;', response['Content-Disposition'])
                response.close()
            with self.assertRaises(ApiError):
                store_image(owner, SimpleUploadedFile('fake.pdf', b'not a PDF'), 'planning')
