"""Add empty, interactive text fields to the RTL printed form. No owner data."""
import json
from pathlib import Path
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, BooleanObject, DecodedStreamObject, DictionaryObject, FloatObject, NameObject, NumberObject, TextStringObject

root=Path(__file__).resolve().parents[1]
temp=root/'tmp/pdfs/legal-intake'
fields=json.loads((temp/'fields.json').read_text(encoding='utf-8'))
writer=PdfWriter()
writer.clone_document_from_reader(PdfReader(temp/'base.pdf'))
assert len(writer.pages)==3
font=DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica'),NameObject('/Encoding'):NameObject('/WinAnsiEncoding')})
font_ref=writer._add_object(font)
resources=DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/Helv'):font_ref})})
refs=ArrayObject()
for field in fields:
    page=writer.pages[field['page']]
    sx=float(page.mediabox.width)/field['pageWidth'];sy=float(page.mediabox.height)/field['pageHeight']
    x=field['x']*sx;y=float(page.mediabox.height)-(field['y']+field['height'])*sy
    w=field['width']*sx;h=field['height']*sy
    appearance=DecodedStreamObject();appearance.set_data(b'q Q')
    appearance.update({NameObject('/Type'):NameObject('/XObject'),NameObject('/Subtype'):NameObject('/Form'),NameObject('/BBox'):ArrayObject([FloatObject(0),FloatObject(0),FloatObject(w),FloatObject(h)]),NameObject('/Resources'):resources})
    widget=DictionaryObject({NameObject('/Type'):NameObject('/Annot'),NameObject('/Subtype'):NameObject('/Widget'),NameObject('/FT'):NameObject('/Tx'),NameObject('/T'):TextStringObject(field['name']),NameObject('/TU'):TextStringObject(field['label']),NameObject('/Rect'):ArrayObject([FloatObject(x),FloatObject(y),FloatObject(x+w),FloatObject(y+h)]),NameObject('/F'):NumberObject(4),NameObject('/Ff'):NumberObject(4096),NameObject('/Q'):NumberObject(2),NameObject('/V'):TextStringObject(''),NameObject('/DV'):TextStringObject(''),NameObject('/DA'):TextStringObject('/Helv 11 Tf 0 g'),NameObject('/BS'):DictionaryObject({NameObject('/W'):NumberObject(0)}),NameObject('/P'):page.indirect_reference,NameObject('/AP'):DictionaryObject({NameObject('/N'):writer._add_object(appearance)})})
    ref=writer._add_object(widget);refs.append(ref)
    if '/Annots' not in page:page[NameObject('/Annots')]=ArrayObject()
    page['/Annots'].append(ref);page[NameObject('/Tabs')]=NameObject('/R')
writer.root_object[NameObject('/AcroForm')]=DictionaryObject({NameObject('/Fields'):refs,NameObject('/DR'):resources,NameObject('/DA'):TextStringObject('/Helv 11 Tf 0 g'),NameObject('/NeedAppearances'):BooleanObject(False)})
writer.root_object[NameObject('/Lang')]=TextStringObject('fa-IR')
writer.add_metadata({'/Title':'فرم اطلاعات کسب‌وکار و حریم خصوصی توجیبی','/Author':'Toojibee','/Subject':'Blank owner intake - no assumed contact details or age policy'})
target=root/'output/pdf/toojibee-business-privacy-intake.pdf'
with target.open('wb') as stream:writer.write(stream)
reader=PdfReader(target);canonical=reader.get_fields()
assert set(canonical)=={row['name'] for row in fields}
widgets=[ref for page in reader.pages for ref in page.get('/Annots',[]) if ref.get_object().get('/Subtype')=='/Widget']
assert len(widgets)==len(fields)
for ref in widgets:
    row=ref.get_object();assert canonical[row['/T']].get('/V')==row.get('/V')==''
    assert row['/AP']['/N'].get_data()
# Exercise actual save/reopen with a harmless Latin sample; return only blank PDF.
sample=PdfWriter();sample.clone_document_from_reader(reader)
sample.update_page_form_field_values(None,{'support_email':'example@example.com'},auto_regenerate=False)
with (temp/'fill-validation.pdf').open('wb') as stream:sample.write(stream)
assert PdfReader(temp/'fill-validation.pdf').get_fields()['support_email']['/V']=='example@example.com'
print(json.dumps({'pages':len(reader.pages),'interactiveFields':len(widgets),'output':str(target),'bytes':target.stat().st_size},ensure_ascii=False))
