"""Print-ready news poster using the existing DuckTV photo and QR artwork."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'pdf'
OUT.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('Segoe', 'C:/Windows/Fonts/segoeui.ttf'))
pdfmetrics.registerFont(TTFont('SegoeBold', 'C:/Windows/Fonts/segoeuib.ttf'))
W, H = A4
green = HexColor('#03522d')
c = canvas.Canvas(str(OUT / 'gistrup-ande-tv-nyhed-a4.pdf'), pagesize=A4)
c.setTitle('Nyhed - Gistrup Ande TV på telefon og PC')
c.setStrokeColor(green)
c.setLineWidth(2)
c.rect(14, 14, W-28, H-28)
c.setLineWidth(.5)
c.rect(19, 19, W-38, H-38)

def text(y, value, size, bold=False):
    c.setFillColor(green)
    c.setFont('SegoeBold' if bold else 'Segoe', size)
    c.drawCentredString(W/2, y, value)

c.setFillColor(green)
c.roundRect(W/2-61, H-82, 122, 35, 17, stroke=0, fill=1)
c.setFillColorRGB(1,1,1)
c.setFont('SegoeBold', 20)
c.drawCentredString(W/2, H-71, 'NYHED')
text(H-131, 'Gistrup Ande TV', 38, True)
text(H-166, 'Nu også på din telefon eller PC', 23)

photo = ROOT / 'docs/images/vores-aender-foto.jpg'
with Image.open(photo) as im:
    photo_h = (W-68) * im.height/im.width
photo_top = H-193
c.drawImage(str(photo), 34, photo_top-photo_h, width=W-68, height=photo_h)

qr_size = 190
qr_y = 65
c.drawImage(str(ROOT / 'public/ande-tv-qr.png'), (W-qr_size)/2, qr_y,
            width=qr_size, height=qr_size, mask='auto')
text(qr_y+qr_size+17, 'Scan og kig med i den virtuelle andehave', 17, True)
text(42, 'krauhe.github.io/DuckTV', 14, True)
c.save()

# Verify the actual QR artwork still points to the public site.
sys.path.insert(0, str(ROOT / '.local/qr-tools'))
import zxingcpp
result = zxingcpp.read_barcode(Image.open(ROOT / 'public/ande-tv-qr.png'))
assert result and result.text.rstrip('/') == 'https://krauhe.github.io/DuckTV', result
print('Created A4 poster; QR verified:', result.text)
