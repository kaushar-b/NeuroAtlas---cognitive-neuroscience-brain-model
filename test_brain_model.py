"""Run with:  python -m unittest discover python   (no dependencies needed)"""
import unittest
from brain_model import load_model, run_scenario, run_case

M = load_model()


class DissociationTests(unittest.TestCase):
    def peak(self, scenario, readout, lesions=()):
        return run_scenario(M, scenario, lesions)["readouts"][readout]

    def test_brocas_lesion_spares_comprehension_but_not_speech(self):
        self.assertGreater(self.peak("hear_repeat", "understands", ["broca"]), 0.5)
        self.assertLess(self.peak("hear_repeat", "speaks", ["broca"]), 0.15)

    def test_hm_loses_declarative_memory_keeps_skill(self):
        self.assertEqual(self.peak("memory", "encodes", ["hippocampus", "amygdala"]), 0)
        self.assertGreater(self.peak("skill", "skill", ["hippocampus", "amygdala"]), 0.5)

    def test_sm_sees_but_feels_no_fear(self):
        self.assertEqual(self.peak("snake", "fear", ["amygdala"]), 0)
        self.assertGreater(self.peak("snake", "sees", ["amygdala"]), 0.5)

    def test_pt_faces_fail_voices_work(self):
        self.assertLess(self.peak("see_face", "knows", ["ffa"]), 0.1)
        self.assertGreater(self.peak("hear_voice", "knows", ["ffa"]), 0.5)

    def test_ventral_lesion_leaves_reaching_intact(self):
        self.assertEqual(self.peak("reach", "what", ["ffa"]), 0)
        self.assertGreater(self.peak("reach", "reaches", ["ffa"]), 0.5)

    def test_prefrontal_lesion_prolongs_fear(self):
        healthy = run_scenario(M, "snake")["nodes"]["amygdala"]
        lesion = run_scenario(M, "snake", ["pfc"])["nodes"]["amygdala"]
        self.assertGreater(sum(lesion), sum(healthy))  # no 'it's only a stick' signal

    def test_emotion_boosts_memory(self):
        self.assertGreater(self.peak("memory_emotion", "encodes"), self.peak("memory", "encodes"))

    def test_every_case_runs(self):
        for case in M["cases"]:
            if case["tests"]:
                for row in run_case(M, case["id"]):
                    self.assertTrue(0 <= row["healthy"] <= 1 and 0 <= row["lesioned"] <= 1)


if __name__ == "__main__":
    unittest.main()
