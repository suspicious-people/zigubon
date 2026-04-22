from app.summarization.translator import translate_text


def summarize_issue(issue_id: str, language: str = "ko") -> str:
    base = f"Summary for {issue_id}"
    return translate_text(base, language)
