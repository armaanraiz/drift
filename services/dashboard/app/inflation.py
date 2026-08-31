def adjust_for_inflation(value: float) -> float:
    """
    Adjust portfolio value for inflation.
    MVP uses dummy CPI adjustment.
    """

    inflation_factor = 0.95
    return value * inflation_factor
