# 시험용 NVDA 추가 기능. NVDA가 겪은 일(초점, 앞에 온 창, 라이브 영역, 알림, 효과음, 말을 끊은 까닭)을 적는다.
# 읽은 말은 synthDrivers/malloEar.py가 적는다.
import os
import traceback

import api
import globalPluginHandler
import nvwave
from speech import extensions
from synthDrivers.malloEar import put


def _look(obj):
	out = {}
	for key, get in (
		("name", lambda: (obj.name or "")[:200]),
		("role", lambda: obj.role.displayString),
		("app", lambda: obj.appModule.appName),
		("win", lambda: obj.windowClassName),
		("states", lambda: ", ".join(sorted(s.name for s in obj.states))),
	):
		try:
			out[key] = get()
		except Exception:  # noqa: BLE001
			out[key] = "?"
	return out


class GlobalPlugin(globalPluginHandler.GlobalPlugin):
	def __init__(self):
		super().__init__()
		extensions.pre_speechQueued.register(self._queued)
		extensions.pre_speechCanceled.register(self._cutting)
		nvwave.decide_playWaveFile.register(self._wave)
		put("켜짐")

	def _queued(self, speechSequence, priority=None):
		put("시킴", text="".join(x for x in speechSequence if isinstance(x, str)))

	def _cutting(self):
		names = [f.name for f in traceback.extract_stack()[:-1] if "extensionPoints" not in f.filename]
		put("그침", by=" < ".join(reversed(names[-7:-1])))

	def _wave(self, fileName=None, **_):
		put("효과음", name=os.path.basename(str(fileName)))
		return False  # 시험하는 곳에는 스피커가 없다

	def event_gainFocus(self, obj, nextHandler):
		ti = getattr(obj, "treeInterceptor", None)
		put("초점", **_look(obj), browse=None if ti is None else not ti.passThrough)
		nextHandler()

	def event_foreground(self, obj, nextHandler):
		put("앞창", **_look(obj))
		nextHandler()

	def event_liveRegionChange(self, obj, nextHandler):
		put("라이브", **_look(obj))
		nextHandler()

	def event_alert(self, obj, nextHandler):
		put("경보", **_look(obj))
		nextHandler()

	def event_UIA_window_windowOpen(self, obj, nextHandler):
		put("새창", **_look(obj))
		nextHandler()

	def event_UIA_notification(self, obj, nextHandler, displayString=None, **_):
		put("UIA알림", text=displayString, front=api.getForegroundObject().appModule.appName, **_look(obj))
		nextHandler()
