import json
import unittest
from unittest.mock import patch
from fastapi import HTTPException
from knowledge import answer, index, process, embed
from download_model import ROOT


class KnowledgeTests(unittest.TestCase):
    def test_unreadable(self):
        for data in (b" ", b"\x00", b"\xff", b"policy " * 9000):
            with self.assertRaises(HTTPException):
                index(data)

    def test_invalid_question(self):
        for data in (b"{}", b'{"question":" "}', b'{"question":"test","sources":[42]}'):
            with self.assertRaises(HTTPException):
                process("answer", data)
        self.assertEqual(answer("test", [])["mode"], "No match")

    @patch("knowledge.embed", side_effect=lambda texts: [[1]*384 for _ in texts])
    def test_chunk_overlap(self, _):
        parts = index((" ".join(str(i) for i in range(500))).encode())
        self.assertGreater(len(parts), 1)
        self.assertIn(parts[0]["passage"][-60:], parts[1]["passage"])

    @patch.dict("os.environ", VYNTORA_OLLAMA_MODEL="mock")
    @patch("knowledge.urlopen")
    def test_generated_source(self, post):
        post.return_value.__enter__.return_value.read.return_value = json.dumps({
            "response": json.dumps({"answer": "30 days", "source": 2})
        })
        result = answer("How long?", ["Shipping", "30 days"])
        self.assertEqual(result["source"], 2)

    @unittest.skipUnless((ROOT/"model.onnx").exists(), "Download MiniLM to test inference")
    @patch.dict("os.environ", VYNTORA_OLLAMA_MODEL="")
    def test_real_semantic_search(self):
        question = "How long do customers have to return a purchase?"
        passages = ["All staff work in London.", "Customers may return purchases within 30 days of delivery."]
        q, other, target = embed([question] + passages)
        self.assertEqual(len(q), 384)
        self.assertGreater(sum(a*b for a,b in zip(q,target)), .35)
        self.assertLess(sum(a*b for a,b in zip(q,other)), .35)
        self.assertEqual(answer(question, passages)["source"], 2)
