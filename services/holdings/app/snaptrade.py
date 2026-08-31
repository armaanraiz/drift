from datetime import date, timedelta

from snaptrade_client import SnapTrade
from backend.db.repository import (
    get_snaptrade_creds,
    save_snaptrade_creds,
)
from .schemas import AddStockRequest
from .service import add_stock

snaptrade = SnapTrade(
    client_id="DRIFT-FINANCIAL-TEST-ANOBI",
    consumer_key="OCZ8xkdefJZKNDCPmX8I6lwWKoS2MY8bKn1lQ2jJwpTu3obc3R",
)


def get_snaptrade_connection_url(user_id: int, broker: str) -> str:
    target_user_id = str(user_id)

    users_list_response = snaptrade.authentication.list_snap_trade_users()
    registered_users = users_list_response.body

    if target_user_id not in registered_users:
        register_response = snaptrade.authentication.register_snap_trade_user(
            user_id=target_user_id
        )
        user_secret = register_response.body["userSecret"]

        save_snaptrade_creds(user_id, user_secret)
    else:
        user_secret = get_snaptrade_creds(user_id)

    redirect_response = snaptrade.authentication.login_snap_trade_user(
        user_id=target_user_id,
        user_secret=user_secret,
        broker=broker,
        immediate_redirect=True,
    )

    return redirect_response.body["redirectURI"]


def sync_snaptrade_holdings(user_id: int) -> list[dict]:
    """Pull holdings from connected brokerage and import into Drift portfolios.

    Returns a list of dicts describing each imported holding.
    Auto-routes to US or AUS portfolio based on symbol suffix (.AX = AUS).
    """
    user_secret = get_snaptrade_creds(user_id)
    if not user_secret:
        raise ValueError("No SnapTrade credentials found. Connect a broker first.")

    response = snaptrade.account_information.list_user_accounts(
        user_id=str(user_id), user_secret=user_secret
    )

    imported: list[dict] = []

    for account in response.body:
        account_id = account["id"]
        holdings_response = snaptrade.account_information.get_user_account_positions(
            account_id=account_id, user_id=str(user_id), user_secret=user_secret
        )

        for holding in holdings_response.body:
            print(f"[SnapTrade] Raw holding keys: {list(holding.keys())}")
            try:
                symbol = holding["symbol"]["symbol"]["symbol"]
            except (KeyError, TypeError):
                print(
                    f"[SnapTrade] Skipping holding, can't parse symbol: {holding.get('symbol')}"
                )
                continue
            quantity = holding.get("units", 0)
            purchase_price = holding.get("average_purchase_price", 0)
            # Try tax_lots first for real purchase date, then top-level openedDate
            purchase_date = None
            tax_lots = holding.get("tax_lots") or []
            if tax_lots:
                raw = tax_lots[0].get("original_purchase_date")
                if raw:
                    purchase_date = raw[:10]  # "2024-06-15T..." → "2024-06-15"
            if not purchase_date:
                purchase_date = holding.get("openedDate")
            if not purchase_date:
                # Default to 3 years ago for a visible inflation adjustment in demos
                purchase_date = (date.today() - timedelta(days=365 * 3)).isoformat()

            print(
                f"[SnapTrade] {symbol}: qty={quantity}, price={purchase_price}, date={purchase_date}"
            )

            if quantity <= 0 or purchase_price <= 0:
                print(f"[SnapTrade] Skipping {symbol}: invalid qty/price")
                continue

            try:
                result = add_stock(
                    user_id,
                    AddStockRequest(
                        symbol=symbol,
                        quantity=quantity,
                        purchase_price=purchase_price,
                        purchase_date=purchase_date,
                    ),
                )
                imported.append(
                    {
                        "symbol": result.symbol,
                        "quantity": result.quantity,
                        "purchase_price": result.purchase_price,
                        "market": "AUS" if symbol.upper().endswith(".AX") else "US",
                    }
                )
            except Exception as e:
                print(f"[SnapTrade] Failed to add {symbol}: {e}")
                continue

    return imported
