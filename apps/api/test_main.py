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
