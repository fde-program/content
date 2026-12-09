"""Built-in copy of langchain_text_splitters.RecursiveCharacterTextSplitter, used only when the page
cannot install the real package (offline, or PyPI unreachable). It ports the library's own split logic
(langchain-text-splitters 1.2.0, MIT license) with the same constructor and split_text()."""
import re

def _split_keep(text, sep):
    if not sep:
        return list(text)
    parts = re.split("(" + re.escape(sep) + ")", text)
    out = [parts[i] + parts[i + 1] for i in range(1, len(parts), 2)]
    if len(parts) % 2 == 0:
        out += parts[-1:]
    out = [parts[0]] + out
    return [s for s in out if s]

class RecursiveCharacterTextSplitter:
    def __init__(self, chunk_size=4000, chunk_overlap=200, separators=None, length_function=len, **_):
        if chunk_overlap > chunk_size:
            raise ValueError(f"Got a larger chunk overlap ({chunk_overlap}) than chunk size ({chunk_size}), should be smaller.")
        self.size, self.overlap, self.len = chunk_size, chunk_overlap, length_function
        self.seps = separators or ["\n\n", "\n", " ", ""]

    def _merge(self, splits):
        docs, cur, total = [], [], 0
        for d in splits:
            n = self.len(d)
            if total + n > self.size:
                if cur:
                    t = "".join(cur).strip()
                    if t:
                        docs.append(t)
                    while total > self.overlap or (total + n > self.size and total > 0):
                        total -= self.len(cur[0])
                        cur = cur[1:]
            cur.append(d)
            total += n
        t = "".join(cur).strip()
        if t:
            docs.append(t)
        return docs

    def _split(self, text, seps):
        final, sep, rest = [], seps[-1], []
        for i, s in enumerate(seps):
            if not s:
                sep = s
                break
            if s in text:
                sep, rest = s, seps[i + 1:]
                break
        good = []
        for s in _split_keep(text, sep):
            if self.len(s) < self.size:
                good.append(s)
            else:
                if good:
                    final.extend(self._merge(good))
                    good = []
                final.extend(self._split(s, rest) if rest else [s])
        if good:
            final.extend(self._merge(good))
        return final

    def split_text(self, text):
        return self._split(text, self.seps)
