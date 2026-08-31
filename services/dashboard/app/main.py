from fastapi import FastAPI
from .router import router

app = FastAPI(
    title="DRIFT - Dashboard",
    version="0.1.0",
)

app.include_router(router)


@app.get("/health")
def health():
    return {"status": "ok"}
