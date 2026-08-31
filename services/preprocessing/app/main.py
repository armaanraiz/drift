from fastapi import FastAPI
from .router import router

app = FastAPI(title="DRIFT - Preprocessing")

app.include_router(router)
