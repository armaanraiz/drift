from fastapi import APIRouter
from .schemas import PreprocessRequest, PreprocessResponse
from .service import preprocess_records

router = APIRouter()


@router.post("/preprocess", response_model=PreprocessResponse)
def preprocess(req: PreprocessRequest):
    processed = preprocess_records(req.records)
    return PreprocessResponse(records=processed)
