"""These tests do not require model downloads."""

import json
import os
from http.client import HTTPConnection
from http.server import HTTPServer
from threading import Thread
from unittest import TestCase
from unittest.mock import patch

from api.explain import handler, parse_solution

SOLUTION = r"""Concept: Pythagoras
Formula: \(c^2=a^2+b^2\)
Step: Substitute $3^2+4^2=25$.
Step: Take the positive square root because a length is positive.
Answer: $5$"""


class GeneratedLesson(TestCase):
    def test_structured_lesson(self):
        lesson = parse_solution(SOLUTION)
        self.assertEqual(lesson["formula"], "$c^2=a^2+b^2$")
        self.assertEqual(lesson["source"], "generated")
        self.assertEqual(len(lesson["steps"]), 2)
        self.assertEqual(lesson["answer"], "$5$")

    def test_reject_bad_solutions(self):
        for text in [
            "Clarify: Include both dimensions.",
            SOLUTION.split("Answer:")[0],
            SOLUTION.replace("Step: Substitute $3^2+4^2=25$.", "Step: 1"),
            SOLUTION.replace("Step: Substitute $3^2+4^2=25$.", "Step: "),
            SOLUTION.replace("Pythagoras", "<think>"),
            SOLUTION.replace("Pythagoras", "https://example.org"),
        ]:
            self.assertIsNone(parse_solution(text))

    @patch.dict(os.environ, TUTOR_COMPUTE_KEY="test-only")
    @patch("api.explain.explain", return_value=parse_solution(SOLUTION))
    def test_private_endpoint(self, generate):
        with HTTPServer(("127.0.0.1", 0), handler) as server:
            for auth, question, expected in [
                ("", "question", 403),
                ("Bearer invalid", "question", 403),
                ("Bearer test-only", " ", 400),
                ("Bearer test-only", "x" * 6000, 400),
                ("Bearer test-only", "3,4,?", 200),
            ]:
                thread = Thread(target=server.handle_request, daemon=True)
                thread.start()
                conn = HTTPConnection(*server.server_address, timeout=5)
                conn.request(
                    "POST",
                    "/api/explain",
                    json.dumps(dict(question=question)),
                    {"Authorization": auth},
                )
                res = conn.getresponse()
                self.assertEqual(res.status, expected)
                self.assertIn("no-store", res.headers["Cache-Control"])
                res.read()
                conn.close()
                thread.join(5)
            generate.assert_called_once_with("3,4,?")
