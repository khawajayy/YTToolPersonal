from __future__ import annotations

import re
from collections import Counter
from typing import Any

from app.models import HookAnalysis, KeywordItem, TranscriptSegment

STOPWORDS = {
    "the", "and", "that", "this", "with", "for", "you", "your", "are", "was",
    "were", "have", "has", "had", "not", "but", "what", "all", "can", "when",
    "there", "their", "they", "them", "will", "would", "could", "should",
    "from", "about", "into", "just", "like", "know", "really", "going", "get",
    "got", "one", "out", "now", "how", "more", "some", "very", "here", "then",
    "than", "also", "been", "being", "make", "made", "want", "need", "think",
    "see", "look", "right", "well", "yeah", "okay", "actually", "literally",
    "basically", "thing", "things", "something", "because", "where", "which",
    "while", "these", "those", "only", "over", "after", "before", "much",
    "many", "most", "other", "even", "back", "down", "good", "great", "take",
    "come", "came", "give", "way", "our", "his", "her", "she", "him", "who",
    "why", "dont", "cant", "wont", "didnt", "isnt", "arent", "youre", "theyre",
    "thats", "theres", "heres", "ive", "weve", "youve", "its", "hes", "shes",
    "let", "lets", "say", "said", "going", "gonna", "wanna", "kind", "sort",
    "pretty", "still", "every", "first", "last", "next", "same", "different",
    "little", "mean", "sure", "maybe", "always", "never", "ever", "around",
    "through", "under", "again", "does", "did", "doing", "done", "use", "using",
    "used", "put", "try", "trying", "start", "started", "music", "applause",
}


def format_timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def _clean_text(text: str) -> str:
    text = text.replace("\n", " ").replace("\r", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def analyze_transcript(
    segments: list[TranscriptSegment],
    duration_seconds: int = 0,
) -> tuple[str, HookAnalysis]:
    if not segments:
        return "", HookAnalysis()

    lines: list[str] = []
    hook_30_parts: list[str] = []
    hook_60_parts: list[str] = []
    all_parts: list[str] = []

    for seg in segments:
        cleaned = _clean_text(seg.text)
        if not cleaned:
            continue
        lines.append(f"[{seg.timestamp}] {cleaned}")
        all_parts.append(cleaned)
        if seg.start <= 30.0:
            hook_30_parts.append(cleaned)
        if seg.start <= 60.0:
            hook_60_parts.append(cleaned)

    timestamped_script = "\n".join(lines)
    hook_30s = " ".join(hook_30_parts).strip()
    hook_60s = " ".join(hook_60_parts).strip()
    full_text = " ".join(all_parts).strip()

    all_words = re.findall(r"[A-Za-z0-9']+", full_text)
    total_word_count = len(all_words)
    hook_30s_word_count = len(re.findall(r"[A-Za-z0-9']+", hook_30s))
    hook_60s_word_count = len(re.findall(r"[A-Za-z0-9']+", hook_60s))

    # Determine speaking duration
    spoken_seconds = duration_seconds
    if spoken_seconds <= 0 and segments:
        last = segments[-1]
        spoken_seconds = int(last.start + last.duration)
    speaking_pace_wpm = (
        round((total_word_count / spoken_seconds) * 60.0, 1)
        if spoken_seconds > 0 and total_word_count > 0
        else 0.0
    )

    # Keyword & bigram extraction
    normalized = [
        re.sub(r"'+", "", w.lower())
        for w in all_words
    ]
    filtered = [
        w for w in normalized
        if len(w) >= 3 and w not in STOPWORDS and not w.isdigit()
    ]

    word_counts = Counter(filtered)
    top_keywords = [
        KeywordItem(term=term, count=count)
        for term, count in word_counts.most_common(12)
        if count >= 2
    ]

    bigrams: list[str] = []
    for i in range(len(normalized) - 1):
        w1, w2 = normalized[i], normalized[i + 1]
        if (
            len(w1) >= 3
            and len(w2) >= 3
            and w1 not in STOPWORDS
            and w2 not in STOPWORDS
            and not w1.isdigit()
            and not w2.isdigit()
        ):
            bigrams.append(f"{w1} {w2}")

    phrase_counts = Counter(bigrams)
    top_phrases = [
        KeywordItem(term=term, count=count)
        for term, count in phrase_counts.most_common(8)
        if count >= 2
    ]

    return timestamped_script, HookAnalysis(
        hook_30s=hook_30s,
        hook_60s=hook_60s,
        hook_30s_word_count=hook_30s_word_count,
        hook_60s_word_count=hook_60s_word_count,
        total_word_count=total_word_count,
        speaking_pace_wpm=speaking_pace_wpm,
        top_keywords=top_keywords,
        top_phrases=top_phrases,
    )


def fetch_transcript(
    video_id: str,
    languages: list[str] | None = None,
) -> tuple[list[TranscriptSegment], str | None, str | None]:
    """
    Fetch timestamped transcript using youtube-transcript-api (v1.x compatible).
    Returns (segments, detected_language, error_message).
    """
    langs = languages or ["en"]
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except Exception as exc:
        return [], None, f"youtube-transcript-api not available: {exc}"

    try:
        api = YouTubeTranscriptApi()
        # Try direct fetch in preferred languages first
        try:
            fetched = api.fetch(video_id, languages=langs)
            detected_lang = getattr(fetched, "language_code", None) or langs[0]
            raw_items: list[Any] = list(fetched)
        except Exception:
            # Fallback: list available transcripts and pick manual -> generated -> first available
            transcript_list = api.list(video_id)
            chosen = None
            try:
                chosen = transcript_list.find_manually_created_transcript(langs)
            except Exception:
                try:
                    chosen = transcript_list.find_generated_transcript(langs)
                except Exception:
                    for item in transcript_list:
                        chosen = item
                        break
            if chosen is None:
                return [], None, "No transcript available for this video."
            detected_lang = getattr(chosen, "language_code", None)
            raw_items = list(chosen.fetch())

        segments: list[TranscriptSegment] = []
        for item in raw_items:
            if isinstance(item, dict):
                start = float(item.get("start", 0.0))
                duration = float(item.get("duration", 0.0))
                text = _clean_text(str(item.get("text", "")))
            else:
                start = float(getattr(item, "start", 0.0))
                duration = float(getattr(item, "duration", 0.0))
                text = _clean_text(str(getattr(item, "text", "")))
            if not text:
                continue
            segments.append(
                TranscriptSegment(
                    start=round(start, 2),
                    duration=round(duration, 2),
                    timestamp=format_timestamp(start),
                    text=text,
                )
            )

        if not segments:
            return [], detected_lang, "Transcript was empty."
        return segments, detected_lang, None
    except Exception as exc:
        msg = str(exc).strip()
        if "TranscriptsDisabled" in msg or "disabled" in msg.lower():
            return [], None, "Transcripts are disabled for this video."
        if "NoTranscriptFound" in msg:
            return [], None, "No transcript found for this video."
        return [], None, f"Transcript unavailable: {msg[:180]}"
