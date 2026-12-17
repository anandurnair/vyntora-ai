import unittest
from io import BytesIO
from openpyxl import Workbook
from main import decode_sales, HTTPException

headers = ["Ref","Item name","Order date","Qty","Unit cost","Department","Rate"]
values = ["secret","Arc, mini","2026-01-05",3,50,"Audio",90]
order = "2,1,5,3,6,4"


class MappingTests(unittest.TestCase):
    def test_csv(self):
        data = (",".join(headers)+'\nsecret,"Arc, mini",2026-01-05T15:00:00,3,₹50,Audio,90').encode()
        self.assertEqual(decode_sales(data, preview=True)["mapping"], [2,1,5,3,6,4])
        self.assertEqual(decode_sales(data, order), [
            dict(product="Arc, mini", category="Audio", units=3, price=9000, cost=5000, day="2026-01-05")
        ])

    def test_paste(self):
        for sep in ["\t",";"]:
            data = (sep.join(headers)+"\r\n"+sep.join(map(str,values))).encode()
            self.assertEqual(decode_sales(data,order)[0]["product"],"Arc, mini")
            for invalid in ["1,1,2,3,4,5","1,2,3,4,5,7","1,2","",None]:
                with self.assertRaises(HTTPException):
                    decode_sales(data,invalid)

    def test_excel(self):
        book = Workbook()
        book.active.append(headers)
        book.active.append(values)
        output = BytesIO()
        book.save(output)
        data = output.getvalue()
        self.assertEqual(decode_sales(data,preview=True)["header"],headers)
        self.assertEqual(decode_sales(data,order)[0]["cost"],5000)

    def test_conflicting_aliases(self):
        data = b"Date,Item,SKU,Units,Price,Cost,Category\n2026-01-01,A,B,2,10,5,C"
        self.assertEqual(decode_sales(data,preview=True)["mapping"][1],-1)
        with self.assertRaises(HTTPException):
            decode_sales(data+b"\n2026-01-02,A", "0,1,6,3,4,5")

    def test_date_order(self):
        data = b"Ref,Item,Date,Qty,Cost,Category,Price\nX,A,03/04/2026,2,5,C,10"
        with self.assertRaises(HTTPException):
            decode_sales(data, order)
        self.assertEqual(decode_sales(data,"dmy:"+order)[0]["day"],"2026-04-03")
        self.assertEqual(decode_sales(data,"mdy:"+order)[0]["day"],"2026-03-04")

    def test_diagnostics(self):
        for value, field in [("31/02/2026,3,5","date"),("05/01/2026,0,5","Units"),("05/01/2026,3,-2","Unit cost")]:
            data = f"Ref,Item,Date,Qty,Cost,Category,Price\nX,A,{value},C,10"
            with self.assertRaises(HTTPException) as caught:
                decode_sales(data.encode(),"dmy:"+order)
            self.assertIn(field+" on line 2",caught.exception.detail)
