"""Editable Word edition of the existing blank Persian intake; no owner data."""
from pathlib import Path
import sys
from lxml import html, etree
from docx import Document
from docx.shared import Mm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_ROW_HEIGHT_RULE, WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

root=Path(__file__).resolve().parents[1]
source=html.fromstring((root/'output/pdf/toojibee-business-privacy-intake.html').read_text(encoding='utf-8'))
skill=Path('C:/Users/Top/.codex/plugins/cache/openai-primary-runtime/documents/26.1214.11506/skills/documents')
sys.path.insert(0,str(skill/'scripts'))
from content_controls import make_sdt

doc=Document();section=doc.sections[0]
section.page_width=Mm(210);section.page_height=Mm(297)
section.top_margin=Mm(15);section.bottom_margin=Mm(14)
section.left_margin=Mm(16);section.right_margin=Mm(16)
section.footer_distance=Mm(7);section.header_distance=Mm(7)
FONT='Tahoma'
for name in ['Normal','Title','Heading 1','Header','Footer']:
    style=doc.styles[name];style.font.name=FONT;style.font.size=Pt(11)
    fonts=style.element.get_or_add_rPr().get_or_add_rFonts()
    for key in ['ascii','hAnsi','eastAsia','cs']:fonts.set(qn('w:'+key),FONT)
    for key in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:fonts.attrib.pop(qn('w:'+key),None)
normal=doc.styles['Normal'].paragraph_format
normal.space_before=Pt(0);normal.space_after=Pt(5);normal.line_spacing=1.1

def rtl(p,size=11,bold=False,color='29271F'):
    prop=p._p.get_or_add_pPr()
    if prop.find(qn('w:bidi')) is None:
        bidi=OxmlElement('w:bidi');bidi.set(qn('w:val'),'1');prop.insert(0,bidi)
    p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    prop.find(qn('w:jc')).set(qn('w:val'),'start')
    for r in p.runs:
        r.font.name=FONT;r.font.size=Pt(size);r.font.bold=bold;r.font.color.rgb=RGBColor.from_string(color)
        rp=r._r.get_or_add_rPr();rp.append(OxmlElement('w:rtl'))
        fonts=rp.get_or_add_rFonts()
        for key in ['ascii','hAnsi','eastAsia','cs']:fonts.set(qn('w:'+key),FONT)
        sz=OxmlElement('w:szCs');sz.set(qn('w:val'),str(int(size*2)));rp.append(sz)
    return p

def margins(cell,value=65):
    pr=cell._tc.get_or_add_tcPr();m=OxmlElement('w:tcMar')
    for side in ['top','bottom','left','right']:
        node=OxmlElement('w:'+side);node.set(qn('w:w'),str(value));node.set(qn('w:type'),'dxa');m.append(node)
    pr.append(m)

def no_split(row):row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
ids=[]
def field(cell,entry):
    label=entry.getparent().find_class('label')[0].text_content().strip()
    p=cell.paragraphs[0];p.add_run(label);rtl(p,10.5,True)
    p.paragraph_format.keep_with_next=True;p.paragraph_format.space_after=Pt(4)
    box=cell.add_table(rows=1,cols=1);box.autofit=False
    box_width=cell.width-Mm(3)
    box.columns[0].width=box_width
    tc=box.cell(0,0);tc.width=box_width;margins(tc,75)
    box._tbl.tblPr.find(qn('w:tblW')).set(qn('w:w'),str(int(box_width/635)))
    box._tbl.tblPr.find(qn('w:tblW')).set(qn('w:type'),'dxa')
    borders=OxmlElement('w:tblBorders')
    for side in ['top','left','bottom','right']:
        node=OxmlElement('w:'+side)
        for k,v in [('val','single'),('sz','5'),('color','B1AA9B')]:node.set(qn('w:'+k),v)
        borders.append(node)
    box._tbl.tblPr.append(borders)
    height=int(entry.get('style','height:42px').split(':')[1].replace('px',''))*.75
    box.rows[0].height=Pt(height);box.rows[0].height_rule=WD_ROW_HEIGHT_RULE.AT_LEAST;no_split(box.rows[0])
    answer=tc.paragraphs[0];answer.add_run(' ');rtl(answer)
    answer.paragraph_format.space_after=Pt(0)
    run=answer.runs[0];control=make_sdt(entry.get('data-name'),' ',run._r.rPr)
    control.find(qn('w:sdtPr')).find(qn('w:text')).set(qn('w:multiLine'),'1')
    control.find(qn('w:sdtPr')).find(qn('w:alias')).set(qn('w:val'),label)
    id_el=OxmlElement('w:id');id_el.set(qn('w:val'),str(1000+len(ids)));control.find(qn('w:sdtPr')).append(id_el)
    answer._p.replace(run._r,control);ids.append(entry.get('data-name'))
    tail=cell.paragraphs[-1];tail.paragraph_format.space_after=Pt(0);tail.paragraph_format.space_before=Pt(0)
    tail.paragraph_format.line_spacing=Pt(1);tail.add_run().font.size=Pt(1)

pages=source.find_class('page')
for index,page in enumerate(pages):
    if index:doc.add_page_break()
    header=doc.add_paragraph('توجیبی، فرم تکمیل اطلاعات')
    rtl(header,10,True,'9C4A0B')
    border=OxmlElement('w:pBdr');bottom=OxmlElement('w:bottom')
    for k,v in [('val','single'),('sz','10'),('color','E87524')]:bottom.set(qn('w:'+k),v)
    border.append(bottom);header._p.get_or_add_pPr().append(border)
    title=doc.add_paragraph(page.find('h1').text,style='Heading 1');rtl(title,17,True)
    title.paragraph_format.space_after=Pt(7)
    intro=page.xpath('./p')[0].text_content();rtl(doc.add_paragraph(intro),10.5)
    guide=doc.add_paragraph('داخل کادرها کلیک کن و پاسخ را بنویس. «فعلاً نداریم» و «نمی‌دانم» پاسخ‌های معتبرند.')
    rtl(guide,10,color='625B4D');guide.paragraph_format.space_after=Pt(9)
    entries=page.find_class('entry');rows=[];pending=[]
    for entry in entries:
        full='full' in entry.getparent().get('class','').split()
        if full:
            if pending:rows.append(pending);pending=[]
            rows.append([entry])
        else:
            pending.append(entry)
            if len(pending)==2:rows.append(pending);pending=[]
    if pending:rows.append(pending)
    for group in rows:
        outer=doc.add_table(rows=1,cols=len(group));outer.autofit=False;outer.alignment=WD_TABLE_ALIGNMENT.CENTER
        bidi=OxmlElement('w:bidiVisual');outer._tbl.tblPr.append(bidi)
        for col in outer.columns:col.width=Mm(178/len(group))
        no_split(outer.rows[0])
        for cell,entry in zip(outer.rows[0].cells,group):cell.width=Mm(178/len(group));margins(cell,35);field(cell,entry)
        gap=doc.add_paragraph();gap.paragraph_format.space_after=Pt(2);gap.paragraph_format.space_before=Pt(0);gap.paragraph_format.line_spacing=Pt(2);gap.add_run().font.size=Pt(2)
    for warning in page.find_class('warning'):rtl(doc.add_paragraph(warning.text_content()),9,color='625B4D')

footer=section.footer.paragraphs[0]
rtl(footer,8,color='625B4D');footer.add_run('فرم تکمیل‌شده فقط برای ادامهٔ همین بررسی ارسال شود؛ خودکار منتشر نمی‌شود.  ')
for instruction in ['PAGE','NUMPAGES']:
    if instruction=='NUMPAGES':footer.add_run(' از ')
    field_el=OxmlElement('w:fldSimple');field_el.set(qn('w:instr'),instruction);footer._p.append(field_el)
rtl(footer,8,color='625B4D')
doc.core_properties.title='فرم اطلاعات کسب‌وکار و حریم خصوصی توجیبی'
doc.core_properties.author='Toojibee';doc.core_properties.last_modified_by='Toojibee'
settings=doc.settings.element;lang=OxmlElement('w:themeFontLang');lang.set(qn('w:val'),'fa-IR');lang.set(qn('w:bidi'),'fa-IR');settings.append(lang)
out=root/'output/docx/toojibee-business-privacy-intake.docx';out.parent.mkdir(parents=True,exist_ok=True);doc.save(out)
from zipfile import ZipFile
with ZipFile(out) as z:
    xml=etree.fromstring(z.read('word/document.xml'));ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
    tags=xml.xpath('//w:sdtPr/w:tag/@w:val',namespaces=ns)
    assert len(tags)==len(set(tags))==27
    assert set(tags)==set(ids)
    assert not xml.xpath('//w:documentProtection',namespaces=ns)
print(out)
