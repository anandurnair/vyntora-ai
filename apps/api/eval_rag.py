"""Offline retrieval and excerpt benchmark matching search_documents' cosine cutoff."""
import os
import numpy as np
from knowledge import embed,answer

corpus = [
    "Customers can return unopened orders within 30 days.",
    "Standard shipping takes five working days.",
    "The annual revenue target is 20 million rupees.",
    "All laptops have a two-year hardware warranty.",
    "Employees receive 18 paid vacation days per year.",
    "Suppliers must be paid within 45 days of invoicing.",
]
cases = [
    ("How long do customers have to return an order?",0),
    ("How many days does standard shipping take?",1),
    ("What is our yearly sales goal?",2),
    ("How long is the laptop warranty?",3),
    ("How much paid leave do employees get?",4),
    ("When should supplier invoices be paid?",5),
    ("How many moons does Saturn have?",None),
    ("What is the capital of Sweden?",None),
]

if __name__ == "__main__":
    os.environ.pop("VYNTORA_OLLAMA_MODEL",None)
    vectors=np.array(embed(corpus))
    scores=np.array(embed([q for q,_ in cases])) @ vectors.T
    first=recall=cited=rejected=0
    for (question,target),row in zip(cases,scores):
        hits=[i for i in (-row).argsort()[:4] if row[i]>=0.35]
        result=answer(question,[corpus[i] for i in hits])
        if target is None:
            rejected+=int(result["mode"]=="No match")
            continue
        first+=int(bool(hits) and hits[0]==target)
        recall+=int(target in hits)
        cited+=int(result["answer"]==corpus[target] and hits[result["source"]-1]==target)
    print(f"Top 1 {first}/6, recall@4 {recall}/6, cited answer {cited}/6, abstention {rejected}/2")
    if min(first,recall,cited)<5 or rejected<2:
        raise SystemExit(1)
