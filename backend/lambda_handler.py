import os

from mangum import Mangum

from .main import app

api_root_path = os.getenv("API_ROOT_PATH", "")

handler = Mangum(app, api_gateway_base_path=api_root_path or "/")
