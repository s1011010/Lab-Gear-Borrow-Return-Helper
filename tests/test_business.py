"""可复跑的业务规则验证。全部在临时数据库副本上运行，不污染交付数据。

运行：python -m unittest discover -s tests -v
"""
from __future__ import annotations

import tempfile
import unittest
from datetime import date
from pathlib import Path

from app import assistant, config, store

HANDOVER = date(2026, 12, 18)


class BusinessRuleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "test_duty.db"
        self.info = store.init_db(reset=True, db_path=self.db)

    def tearDown(self):
        self.tmp.cleanup()

    def test_seed_matches_handover_state(self):
        self.assertEqual((self.info["devices"], self.info["records"]), (36, 72))
        ov = store.overview(HANDOVER, self.db)
        self.assertEqual((ov["total_devices"], ov["in_stock"], ov["out"], ov["overdue"]), (36, 29, 7, 1))
        active = {d["asset_id"] for d in store.list_devices(HANDOVER, self.db) if d["state"] != "in_stock"}
        self.assertEqual(active, {"DK-01", "DK-06", "MT-01", "RB-03", "TH-04", "UG-02", "US-04"})
        overdue = [d for d in store.list_devices(HANDOVER, self.db) if d["state"] == "overdue"]
        self.assertEqual([d["asset_id"] for d in overdue], ["MT-01"])

    def test_model_not_sufficient_to_identify_asset(self):
        devices = store.list_devices(HANDOVER, self.db)
        esp32 = [d["asset_id"] for d in devices if d["model"] == "ESP32-DevKitC"]
        self.assertEqual(len(esp32), 8)
        self.assertEqual(len({d["asset_id"] for d in devices}), 36)

    def test_checkout_blocked_until_checked_in(self):
        r = store.checkout("DK-04", "测试代称", "蓝牙调试", "2026-12-24", "陈佑楷",
                           at="2026-12-18 18:10", db_path=self.db)
        self.assertEqual(r["ledger_ref"], "07-01")
        self.assertEqual(r["source"], "app")
        with self.assertRaises(store.BusinessError) as ctx:
            store.checkout("DK-04", "另一个代称", "", None, "陈佑楷",
                           at="2026-12-18 18:20", db_path=self.db)
        self.assertEqual(ctx.exception.code, "already_out")

        done = store.checkin("DK-04", "周未", at="2026-12-19 09:00", db_path=self.db)
        self.assertEqual(done["checkin_teacher"], "周未")
        again = store.checkout("DK-04", "第三位代称", "", None, "陈佑楷",
                               at="2026-12-19 10:00", db_path=self.db)
        self.assertEqual(again["ledger_ref"], "07-02")
        history = store.list_records(asset_id="DK-04", db_path=self.db)
        self.assertEqual(len(history), 3)  # 原始 1 笔 + 新借出 2 笔
        self.assertTrue(any(r["borrower"] == "测试代称" for r in history))

    def test_due_date_and_chat_do_not_replace_checkin(self):
        # MT-01 约定 12-17，基准 12-18 已逾期，但没有点收签认
        mt = next(d for d in store.list_devices(HANDOVER, self.db) if d["asset_id"] == "MT-01")
        self.assertEqual(mt["state"], "overdue")
        conn = store.connect(self.db)
        try:
            active = store.active_record(conn, "MT-01")
        finally:
            conn.close()
        self.assertIsNotNone(active)
        self.assertIsNone(active["checkin_at"])
        with self.assertRaises(store.BusinessError) as ctx:
            store.checkout("MT-01", "测试代称", "", None, "陈佑楷", db_path=self.db)
        self.assertEqual(ctx.exception.code, "already_out")

    def test_correction_is_audited(self):
        target = next(r for r in store.list_records(asset_id="DK-06", db_path=self.db) if not r["checkin_at"])
        updated = store.update_record(target["id"], {"borrower": "核对后代称"}, db_path=self.db)
        self.assertEqual(updated["borrower"], "核对后代称")
        logs = store.audit_logs(20, self.db)
        self.assertTrue(any(log["action"] == "correct" for log in logs))

    def test_assistant_never_guesses_and_never_writes(self):
        ctx = {"today": "2026-12-18", "devices": store.list_devices(HANDOVER, self.db)}
        before = store.overview(HANDOVER, self.db)["total_records"]

        ambiguous = assistant.parse_message("上次那块 ESP32 借我一下", ctx)
        self.assertEqual(ambiguous.status, "needs_review")
        self.assertIsNone(ambiguous.draft["asset_id"])
        self.assertEqual(len(ambiguous.candidates), 8)

        clue = assistant.parse_message("马彦彬只在群里问了 DK-04，人还没来", ctx)
        self.assertEqual(clue.status, "needs_review")
        self.assertEqual(clue.intent, "unknown")

        clear = assistant.parse_message("黄博远想借 ESP32，DK-06，串口联调，下周一送回", ctx)
        self.assertEqual(clear.status, "ok")
        self.assertEqual(clear.intent, "checkout")
        self.assertEqual(clear.draft["asset_id"], "DK-06")
        self.assertEqual(clear.draft["due_date"], "2026-12-21")
        self.assertEqual(store.overview(HANDOVER, self.db)["total_records"], before)


    def test_master_data_add_and_protect_history(self):
        before = store.overview(HANDOVER, self.db)
        store.add_teacher("测试老师", self.db)
        self.assertIn("测试老师", store.list_teachers(self.db))
        dev = store.add_device({
            "asset_id": "zz-99", "name": "测试开发板",
            "model": "ESP32-DevKitC", "home_location": "嵌入式区 A1",
        }, self.db)
        self.assertEqual(dev["asset_id"], "ZZ-99")
        self.assertEqual(store.overview(HANDOVER, self.db)["total_devices"], before["total_devices"] + 1)
        store.checkout("ZZ-99", "测试代称", "", None, "测试老师",
                       at="2026-12-18 18:10", db_path=self.db)
        with self.assertRaises(store.BusinessError) as ctx:
            store.delete_device("ZZ-99", self.db)
        self.assertEqual(ctx.exception.code, "device_in_use")
        with self.assertRaises(store.BusinessError) as ctx2:
            store.delete_teacher("测试老师", self.db)
        self.assertEqual(ctx2.exception.code, "teacher_in_use")
        store.checkin("ZZ-99", "测试老师", at="2026-12-18 19:00", db_path=self.db)
        # 已点收但仍有历史，设备仍不可删
        with self.assertRaises(store.BusinessError) as ctx3:
            store.delete_device("ZZ-99", self.db)
        self.assertEqual(ctx3.exception.code, "device_in_use")
        logs = store.audit_logs(20, self.db)
        actions = {log["action"] for log in logs}
        self.assertTrue({"add_teacher", "add_device"}.issubset(actions))

    def test_master_data_delete_unused(self):
        store.add_teacher("临时老师", self.db)
        store.add_device({
            "asset_id": "XX-01", "name": "临时设备",
            "model": "ESP32-DevKitC", "home_location": "嵌入式区 A1",
        }, self.db)
        store.delete_teacher("临时老师", self.db)
        store.delete_device("XX-01", self.db)
        self.assertNotIn("临时老师", store.list_teachers(self.db))
        self.assertNotIn("XX-01", [d["asset_id"] for d in store.list_devices(HANDOVER, self.db)])


if __name__ == "__main__":
    unittest.main()
