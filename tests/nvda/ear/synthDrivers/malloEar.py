# 시험용 NVDA 목소리. 소리는 내지 않고, 진짜 목소리만큼 시간을 들여 읽으면서
# 무엇을 언제 읽기 시작했고 어디서 끊겼는지를 한 줄씩 적는다.
# 적는 곳은 MALLO_EAR, 한 글자에 걸리는 시간은 MALLO_EAR_MS(보통 빠르기의 한국말 목소리로 재면 130밀리초쯤).
import json
import os
import threading
import time
from collections import OrderedDict, deque

import synthDriverHandler
from speech.commands import (
	BreakCommand,
	CharacterModeCommand,
	IndexCommand,
	LangChangeCommand,
	PhonemeCommand,
	PitchCommand,
	RateCommand,
	VolumeCommand,
)
from synthDriverHandler import VoiceInfo, synthDoneSpeaking, synthIndexReached

_PATH = os.environ.get("MALLO_EAR") or os.path.join(os.environ.get("TEMP", "."), "ear.jsonl")
_CHAR = float(os.environ.get("MALLO_EAR_MS") or 130) / 1000
_file = threading.Lock()


def put(kind, **more):
	"""들린 일 한 줄을 적는다."""
	line = json.dumps({"t": round(time.time() * 1000), "k": kind, **more}, ensure_ascii=False)
	with _file, open(_PATH, "a", encoding="utf-8") as f:
		f.write(line + "\n")


class SynthDriver(synthDriverHandler.SynthDriver):
	name = "malloEar"
	description = "Mallo test ear"
	supportedSettings = ()
	supportedCommands = {  # noqa: RUF012
		BreakCommand,
		CharacterModeCommand,
		IndexCommand,
		LangChangeCommand,
		PhonemeCommand,
		PitchCommand,
		RateCommand,
		VolumeCommand,
	}
	supportedNotifications = {synthIndexReached, synthDoneSpeaking}  # noqa: RUF012

	@classmethod
	def check(cls):
		return True

	def __init__(self):
		super().__init__()
		self._jobs = deque()
		self._turn = threading.Condition()
		self._gen = 0  # 그만 읽으라고 하면 하나 올라간다
		self._n = 0
		self._live = True
		threading.Thread(target=self._read, name="malloEar", daemon=True).start()

	def terminate(self):
		with self._turn:
			self._live = False
			self._gen += 1
			self._turn.notify_all()

	def speak(self, speechSequence):
		with self._turn:
			self._n += 1
			self._jobs.append((self._n, self._gen, list(speechSequence)))
			self._turn.notify_all()

	def cancel(self):
		with self._turn:
			self._gen += 1
			self._jobs.clear()
			self._turn.notify_all()

	def _hold(self, gen, seconds):
		"""seconds 동안 읽는다. 도중에 끊기면 True."""
		with self._turn:
			return self._turn.wait_for(lambda: self._gen != gen, timeout=seconds)

	def _read(self):
		while True:
			with self._turn:
				self._turn.wait_for(lambda: self._jobs or not self._live)
				if not self._live:
					return
				n, gen, seq = self._jobs.popleft()
			text = "".join(x for x in seq if isinstance(x, str))
			put("말", n=n, text=text)
			heard, cut = "", False
			for x in seq:
				if isinstance(x, str):
					need = max(0.12, len(x) * _CHAR)
					start = time.monotonic()
					cut = self._hold(gen, need)
					heard += x[: int(len(x) * min(1, (time.monotonic() - start) / need))] if cut else x
				elif isinstance(x, BreakCommand):
					cut = self._hold(gen, x.time / 1000)
				elif isinstance(x, IndexCommand):
					synthIndexReached.notify(synth=self, index=x.index)
				if cut:
					break
			if cut:
				put("끊김", n=n, heard=heard)
			else:
				put("끝", n=n)
				synthDoneSpeaking.notify(synth=self)

	def _getAvailableVoices(self):
		return OrderedDict(ko=VoiceInfo("ko", "ear", "ko"))

	def _get_voice(self):
		return "ko"

	def _set_voice(self, value):
		pass

	def _get_language(self):
		return "ko"
