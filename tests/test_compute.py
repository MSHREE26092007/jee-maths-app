"""Run from the checkout with python -m unittest discover -s tests -p test_compute.py."""
from unittest import TestCase

from api.compute import solve


class TutorMath(TestCase):
    def test_solutions_include_steps(self):
        samples = {
            "Find the number of diagonals of a regular decagon.": "$35$",
            "How many diagonals does a 21-sided polygon have?": "$189$",
            "How many diagonals are there in a convex polygon with 8 vertices?": "$20$",
            "Find the number of diagonals in a triangle": "$0$",
            "Two positive numbers have sum 14 and product 45. Find both numbers.": "$5$ and $9$",
            "Two numbers with sum 3 and product -10": "$-2$ and $5$",
            "Two positive numbers have sum 5 and product 0": "no positive pair",
            "Two real numbers have sum 1 and product 4": "no real pair",
            "A bag contains 2 red and 3 blue balls. What is the probability of drawing a red ball?": r"\frac{2}{5}",
            "An urn has 8 black and 4 green balls. Find the probability of picking a black ball": r"\frac{2}{3}",
            "limit of sin x / x as x tends to 0": "$1$",
            "lim x->0 (1-cos x)/x^2": r"\frac{1}{2}",
            "lim x->2 (x^2-4)/(x-2)": "$4$",
            "integrate x sin(x) dx": r"\cos",
            "integrate x*sin(x) dx": r"\cos",
            "integrate x*e^x": "e^{x}",
            "Integrate 1/(1+x^2) dx": r"\tan^{-1}",
            "integrate sin(x) from 0 to pi": "$2$",
            "integrate sin^2 x from 0 to pi": r"\frac{\pi}{2}",
            "integrate 2x/(1+x^2)": r"\log",
            "Solve x^3-6x^2+11x-6=0": "1, 2, 3",
            "Solve x^2-5x+6<0": "(2, 3",
            "solve 2x+3y=13 and x-y=4": r"x=5,\quad y=1",
            "Solve sin x = 1/2 in [0,2pi]": r"\frac{5 \pi}{6}",
            "solve 2^x=32": r"\{5\right\}",
            "solve log(x)=2": "e^{2}",
            "Prove that sin^2 x + cos^2 x = 1": "identity holds",
            "Find the determinant of [[1,2,3],[0,1,4],[5,6,0]]": "$1$",
            "find the inverse of [[1,2],[3,4]]": r"\frac{3}{2}",
            "Find the sum of first 20 terms of the AP 2,5,8,...": "$610$",
            "Find the 8th term of GP 3,6,12,...": "$384$",
            "Calculate 10C3": "$120$",
            "Find the coefficient of x^3 in (2+x)^5": "$40$",
            "A fair coin is tossed five times. What is the probability of exactly two heads?": r"\frac{5}{16}",
            "What is the probability of getting a sum of 7 with two dice?": r"\frac{1}{6}",
            "factorise x^3-8": "x - 2",
            "Find the modulus of 3+4i": "$5$",
        }
        for problem, answer in samples.items():
            with self.subTest(problem=problem):
                result = solve(problem)
                self.assertIn(answer, result["answer"])
                self.assertGreaterEqual(len(result["steps"]), 2)
                self.assertTrue(all(result["steps"]))

    def test_rejects_ambiguous_and_excessive_inputs(self):
        for problem in [
            "A bag has 3 green and 7 blue balls. Find the probability of picking two blue balls",
            "integrate 1/x from -1 to 1",
            "solve x^99999=4", "solve x.__class__=0",
            "Solve x^x^x^x=1", "Integrate __import__('os')",
            "A biased coin is tossed 5 times, probability of 3 heads",
            "find 12C35", "Solve 1/x =",
            "prove that sin(x)=x", "Find the sum of the AP 2,5,9",
            "integrate x+y", "solve x!" * 300,
        ]:
            with self.subTest(problem=problem[:50]):
                with self.assertRaises((ValueError, TypeError)):
                    solve(problem)

class ReviewMath(TestCase):
    def test_substitution_and_incorrect_step(self):
        from api.compute import check_algebra
        feedback = check_algebra("Solve 2x+3=11","2x=8\nx=5","$x=4$")["review"]
        self.assertIn("substitution",feedback[0])
        self.assertIn("Equivalent",feedback[1])
        self.assertIn("changed",feedback[2])
        self.assertIn("fails",check_algebra("2x+3=11","","$x=5$")["review"][0])

    def test_arithmetic_and_unsupported(self):
        from api.compute import check_algebra
        self.assertIn("not balance",check_algebra("2+3","2+3=4","5")["review"][0])
        self.assertEqual(check_algebra("a triangle","","17 cm")["review"],[])
