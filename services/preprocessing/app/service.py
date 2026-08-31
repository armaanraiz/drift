from typing import List
from .schemas import OHLCVRecord
from .cleaning import clean_records
from .normalisation import normalise_records
import logging

logger = logging.getLogger(__name__)


def preprocess_records(records: List[OHLCVRecord]) -> List[OHLCVRecord]:
    logger.info(f"Preprocessing {len(records)} records")
    cleaned = clean_records(records)
    normalised = normalise_records(cleaned)
    logger.info("Preprocessing complete")
    return normalised
