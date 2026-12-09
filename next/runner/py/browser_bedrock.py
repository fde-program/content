"""A LangChain chat model that calls Amazon Bedrock's Converse API from the page.
The key comes from the page's memory (lesson_key), is sent only to Bedrock, and is never stored."""
import json
from typing import List

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pyodide.http import pyfetch

import lesson_key


class BrowserBedrock(BaseChatModel):
    model_id: str = "us.anthropic.claude-haiku-5-5"
    region: str = "us-east-1"
    max_tokens: int = 300

    @property
    def _llm_type(self) -> str:
        return "browser-bedrock"

    def _body(self, messages: List[BaseMessage]) -> dict:
        system = [{"text": m.content} for m in messages if isinstance(m, SystemMessage)]
        msgs = [{"role": "assistant" if m.type == "ai" else "user", "content": [{"text": m.content}]}
                for m in messages if not isinstance(m, SystemMessage)]
        return {"system": system, "messages": msgs, "inferenceConfig": {"maxTokens": self.max_tokens}}

    @staticmethod
    def _parse(data: dict) -> ChatResult:
        text = "".join(b.get("text", "") for b in data["output"]["message"]["content"])
        u = data.get("usage", {})
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=text, usage_metadata={
            "input_tokens": u.get("inputTokens", 0), "output_tokens": u.get("outputTokens", 0),
            "total_tokens": u.get("totalTokens", 0)}))])

    def _generate(self, messages, stop=None, run_manager=None, **kw):
        raise NotImplementedError("In the browser, call the chain with ainvoke.")

    async def _agenerate(self, messages, stop=None, run_manager=None, **kw) -> ChatResult:
        key = lesson_key.get()
        if not key:
            raise RuntimeError("No key yet. Paste today's key above the question.")
        url = f"https://bedrock-runtime.{self.region}.amazonaws.com/model/{self.model_id}/converse"
        r = await pyfetch(url, method="POST", body=json.dumps(self._body(messages)),
                          headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        text = await r.string()
        if r.status != 200:
            raise RuntimeError(f"Bedrock answered HTTP {r.status}: {text[:160]}")
        return self._parse(json.loads(text))
