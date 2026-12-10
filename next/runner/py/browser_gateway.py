"""A LangChain chat model that calls the FDE model gateway from the page.
The gateway speaks the Anthropic Messages API and serves Claude Haiku 5.5.
The key (the learner's own fdeg_ gateway key) comes from the page's memory
(lesson_key), is sent only to the gateway, and is never stored."""
import json
from typing import List

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pyodide.http import pyfetch

import lesson_key

GATEWAY = "https://fde-backend.jestercharles.workers.dev/gateway"


class BrowserGateway(BaseChatModel):
    model: str = "claude-haiku-5-5"
    max_tokens: int = 300
    feature: str = "runner-w02d1"

    @property
    def _llm_type(self) -> str:
        return "browser-fde-gateway"

    def _body(self, messages: List[BaseMessage]) -> dict:
        system = "\n\n".join(m.content for m in messages if isinstance(m, SystemMessage))
        msgs = [{"role": "assistant" if m.type == "ai" else "user", "content": m.content}
                for m in messages if not isinstance(m, SystemMessage)]
        body = {"model": self.model, "max_tokens": self.max_tokens, "messages": msgs}
        if system:
            body["system"] = system
        return body

    @staticmethod
    def _parse(data: dict) -> ChatResult:
        # Haiku 5.5 thinks first by default: keep the text blocks only.
        text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
        u = data.get("usage", {})
        i, o = u.get("input_tokens", 0), u.get("output_tokens", 0)
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=text, usage_metadata={
            "input_tokens": i, "output_tokens": o, "total_tokens": i + o}))])

    def _generate(self, messages, stop=None, run_manager=None, **kw):
        raise NotImplementedError("In the browser, call the chain with ainvoke.")

    async def _agenerate(self, messages, stop=None, run_manager=None, **kw) -> ChatResult:
        key = lesson_key.get()
        if not key:
            raise RuntimeError("No key yet. Paste your gateway key above the question.")
        r = await pyfetch(GATEWAY + "/v1/messages", method="POST", body=json.dumps(self._body(messages)),
                          headers={"x-api-key": key, "anthropic-version": "2023-06-01",
                                   "content-type": "application/json", "x-fde-feature": self.feature})
        text = await r.string()
        if r.status != 200:
            try:
                msg = json.loads(text)["error"]["message"]
            except Exception:
                msg = text[:160]
            raise RuntimeError(f"The gateway answered HTTP {r.status}: {msg[:200]}")
        return self._parse(json.loads(text))
