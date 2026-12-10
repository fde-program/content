# Ask the model, using the chunks you just made.
# Your gateway key stays in this page's memory and goes only to the program's model gateway.
import re

from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate

from browser_gateway import BrowserGateway  # lesson helper: the FDE gateway from the page
from ingest import split_handbook

prompt = ChatPromptTemplate.from_messages([
    ("system", "You answer adjusters' questions using only the handbook excerpts given. "
               "Quote the rule you used. If the excerpts don't say, say so."),
    ("human", "Excerpts:\n{context}\n\nQuestion: {question}"),
])

chain = prompt | BrowserGateway(max_tokens=300) | StrOutputParser()


def top_chunks(question, chunks, k=2):
    # Word match for now. Vector search replaces this later today.
    words = lambda s: {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 3}
    q = words(question)
    return sorted(chunks, key=lambda c: -len(q & words(c)))[:k]


async def ask(question: str) -> str:
    context = "\n---\n".join(top_chunks(question, split_handbook()))
    return await chain.ainvoke({"context": context, "question": question})
