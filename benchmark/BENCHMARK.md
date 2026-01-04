# Whisper Model Benchmark Results

**Test Audio:** Alice in Wonderland excerpt (ElevenLabs TTS)
- Chapter 1: 41.26s duration
- Chapter 2: 50.02s duration

**Settings:** `faster-whisper`, `compute_type=int8`, `beam_size=1`, CPU

---

## Timing Results

| Model | Ch1 Time | Ch2 Time | Ch1 RTF | Ch2 RTF |
|-------|----------|----------|---------|---------|
| **tiny** | 1.66s | 1.84s | **0.04x** | **0.04x** |
| **base** | 2.55s | 2.55s | 0.06x | 0.05x |
| **small** | 8.46s | 5.90s | 0.21x | 0.12x |
| **medium** | 16.06s | 17.30s | 0.39x | 0.35x |

*RTF = Real-Time Factor (lower is faster). RTF < 1 means faster than realtime.*

---

## Quality Comparison

### Chapter 1 Transcripts

**TINY:**
> After a while, finding that nothing more happened, she decided on going into the garden at once, but **a lass** for poor Alice. When she got to the door, she found she had forgotten the little golden key, and when she went back to the table for it, she found she could not possibly reach it. She could see it quite plainly through the glass, and she tried her best to climb up **one the legs** of the table, but it was too slippery. And when she had tired herself out with trying, the poor little **things** sat down and cried.

**BASE:**
> After a while, finding that nothing more happened, she decided on going into the garden at once, but **a lass** for poor Alice. When she got to the door, she found she had forgotten the little golden key. And when she went back to the table for it, she found she could not possibly reach it. She could see it quite plainly through the glass. and she tried her best to climb up one of the legs of the table, but it was too slippery and when she had tired herself out with trying, the poor little thing sat down and cried.

**SMALL:**
> After a while, finding that nothing more happened, she decided on going into the garden at once, but **alas** for poor Alice. When she got to the door, she found she had forgotten the little golden key, and when she went back to the table for it, she found she could not possibly reach it. She could see it quite plainly through the glass, and she tried her best to climb up one of the legs of the table, but it was too slippery. And when she had tired herself out with trying, the poor little thing sat down and cried.

**MEDIUM:**
> After a while, finding that nothing more happened, she decided on going into the garden at once, but **alas** for poor Alice. When she got to the door, she found she had forgotten the little golden key, and when she went back to the table for it, she found she could not possibly reach it. She could see it quite plainly through the glass, and she tried her best to climb up one of the legs of the table, but it was too slippery, and when she had tired herself out with trying, the poor little thing sat down and cried.

### Chapter 2 Transcripts

**TINY:**
> Come, there's no use in crying like that," said Alice to herself rather sharply. I advise you to leave off this minute. She generally gave herself very good advice, though she very seldom followed it. And sometimes she scolded herself so severely as to bring tears into her eyes. And once she remembered trying to box her own ears for having cheated herself in a game of croquet, she was playing against herself. For this curious child was very fond of pretending to be two people, but it's no use now, thought poor Alice, to pretend to be two people. Why there's hardly enough of me left to make one respectable person.

**BASE:**
> Come, there's no use in crying like that," said Alice to herself rather sharply. I advise you to leave off this minute. She generally gave herself very good advice, though she very seldom followed it. And sometimes she scolded herself so severely as to bring tears into her eyes. And once she remembered trying to box her own ears for having cheated herself in a game of croquet, she was playing against herself. For this curious child was very fond of pretending to be two people. But it's no use now, thought poor Alice, to pretend to be two people. Why there's hardly enough of me left to make one respectable person.

**SMALL:**
> Come! There's no use in crying like that," said Alice to herself rather sharply. I advise you to leave off this minute. She generally gave herself very good advice, though she very seldom followed it. And sometimes she scolded herself so severely as to bring tears into her eyes. And once she remembered trying to box her own ears for having cheated herself in a game of croquet, she was playing against herself. For this curious child was very fond of pretending to be two people. But it's no use now, thought poor Alice, to pretend to be two people. Why, there's hardly enough of me left to make one respectable person.

**MEDIUM:**
> Come, there's no use in crying like that," said Alice to herself rather sharply. I advise you to leave off this minute. She generally gave herself very good advice, though she very seldom followed it, and sometimes she scolded herself so severely as to bring tears into her eyes. And once she remembered trying to box her own ears for having cheated herself in a game of croquet she was playing against herself. For this curious child was very fond of pretending to be two people. But it's no use now, thought poor Alice, to pretend to be two people. Why there's hardly enough of me left to make one respectable person.

---

## Error Analysis

| Model | Errors Found |
|-------|--------------|
| **tiny** | "a lass" (should be "alas"), "one the legs" (missing "of"), "things" (should be "thing") |
| **base** | "a lass" (should be "alas") |
| **small** | None detected |
| **medium** | None detected |

---

## Recommendation

| Use Case | Recommended Model | Reason |
|----------|-------------------|--------|
| **Speed priority** | `tiny` | 25x realtime, minor errors acceptable for sync |
| **Balanced** | `base` | 16x realtime, good quality, 1 error |
| **Quality priority** | `small` | 8x realtime, perfect transcription |
| **Not recommended** | `medium` | 3x realtime, no quality gain over small |

**For audiobook chapter sync:** Use `base` model - fast enough (2.5s for 41s audio) with acceptable quality for word-level timing synchronization.
