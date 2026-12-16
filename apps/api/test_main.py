import unittest
from main import parse, demo, HTTPException, columns
class Tests(unittest.TestCase):
    def test_demo(self):
        self.assertEqual(len(demo()),1080)
        self.assertEqual(demo(), demo())
    def test_precision(self):
        self.assertEqual(parse(','.join(columns)+'\n2026-05-01,A,B,3,1.15,0')[0]['price'],115)
    def test_bad(self):
        for row in ['','2026-02-30,A,B,2,3,1','2026-01-01,A,B,0,3,1','2026-01-01,A,B,1,NaN,1']:
            with self.assertRaises(HTTPException):
                parse(','.join(columns)+'\n'+row)


class SalesTests(unittest.TestCase):
    def workbook(self, price=100):
        from openpyxl import Workbook
        from datetime import date
        from io import BytesIO
        book = Workbook()
        book.active.append(columns)
        book.active.append([date(2026,6,1),"Arc","Audio",3,price,60])
        output = BytesIO()
        book.save(output)
        return output.getvalue()

    def test_excel_matches_csv(self):
        from main import decode_sales
        csv = b"date,product,category,units,price,cost\n2026-06-01,Arc,Audio,3,100,60"
        self.assertEqual(decode_sales(csv), decode_sales(self.workbook()))

    def test_invalid_excel(self):
        from main import decode_sales
        for content in (b"PKinvalid", self.workbook("=100"), self.workbook(-1)):
            with self.assertRaises(HTTPException):
                decode_sales(content)

    def test_windows(self):
        from main import summarize
        data = summarize('[["2026-06-01","Audio",3,10000,6000],["2026-06-08","Home",2,0,100]]')
        totals = {(r["days"],r["category"]):r for r in data}
        self.assertEqual(totals[0,""]["profit"],11800)
        self.assertEqual(totals[7,""]["profit"],-200)
        self.assertEqual(totals[-7,"Audio"]["revenue"],30000)
        self.assertNotIn((7,"Audio"),totals)

    def test_invalid_metrics(self):
        from main import summarize
        for data in ("[]", "{}", '[["2026-01-01","Audio",1,1.5,1]]'):
            with self.assertRaises(HTTPException):
                summarize(data)
