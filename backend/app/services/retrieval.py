from typing import Any

try:
    import chromadb
except Exception:  # pragma: no cover
    chromadb = None

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
except Exception:  # pragma: no cover
    TfidfVectorizer = None
    cosine_similarity = None

from app.core.config import get_settings


class SemanticSearch:
    def __init__(self, documents: list[dict[str, str]]):
        self.documents = documents
        self.vectorizer = None
        self.matrix = None
        self.collection = None
        self._bootstrap()

    def _bootstrap(self) -> None:
        if chromadb:
            try:
                client = chromadb.PersistentClient(path=str(get_settings().chroma_dir))
                self.collection = client.get_or_create_collection("shipment_intelligence")
                if self.collection.count() == 0:
                    self.collection.add(
                        ids=[doc["id"] for doc in self.documents],
                        documents=[doc["text"] for doc in self.documents],
                        metadatas=[{"source": doc["id"]} for doc in self.documents],
                    )
                return
            except Exception:
                self.collection = None

        if TfidfVectorizer:
            self.vectorizer = TfidfVectorizer(stop_words="english")
            self.matrix = self.vectorizer.fit_transform([doc["text"] for doc in self.documents])

    def search(self, query: str, limit: int = 4) -> list[dict[str, Any]]:
        if self.collection:
            result = self.collection.query(query_texts=[query], n_results=limit)
            docs = result.get("documents", [[]])[0]
            ids = result.get("ids", [[]])[0]
            distances = result.get("distances", [[]])[0] or [0] * len(docs)
            return [
                {"id": item_id, "text": text, "score": round(1 - float(distance), 3)}
                for item_id, text, distance in zip(ids, docs, distances)
            ]

        if self.vectorizer is not None and self.matrix is not None and cosine_similarity:
            query_vector = self.vectorizer.transform([query])
            scores = cosine_similarity(query_vector, self.matrix).flatten()
            ranked = sorted(enumerate(scores), key=lambda item: item[1], reverse=True)[:limit]
            return [
                {"id": self.documents[index]["id"], "text": self.documents[index]["text"], "score": round(float(score), 3)}
                for index, score in ranked
            ]

        return [{"id": doc["id"], "text": doc["text"], "score": 0.5} for doc in self.documents[:limit]]
