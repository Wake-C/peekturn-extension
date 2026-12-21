# Peekturn for YouTube

Peekturn for YouTube is the Chrome and Brave desktop companion to Peekturn for Android (`Wake-C/peekturn`). It turns YouTube English captions into readable complete sentences with instant contextual word lookups and pronunciation.

## Language

### Product & Modes

**Peekturn Family**:
The shared product suite consisting of Peekturn for Android (`Wake-C/peekturn`) and its desktop companion Peekturn for YouTube (`Wake-C/peekturn-extension`).
_Avoid_: Standalone app, unrelated extension

**Free Dictionary Mode**:
The default zero-configuration lookup mode active when no AI API key is configured, serving English definitions from Free Dictionary (Wiktionary) and Simplified Chinese definitions offline from ECDICT.
_Avoid_: Offline-only mode, fallback error state, degraded mode

**BYOK AI Mode**:
The opt-in Bring-Your-Own-Key lookup and sentence-merging mode active when the user configures an OpenAI-compatible provider endpoint, model, and API key.
_Avoid_: Cloud account, hosted AI, subscription mode

### Captions & Transcript

**Raw Cue**:
An original timed caption entry delivered by YouTube before any sentence grouping.
_Avoid_: Raw subtitle, fragment, raw segment

**Merged Sentence**:
A chronological group of consecutive raw cues combined at sentence boundaries without altering the source text, bounded by strict gap, duration, and word ceilings.
_Avoid_: Rewritten subtitle, AI caption, paraphrase

**Transcript**:
The scrollable, clickable full-video reading panel synchronized to playback, showing either merged sentences or raw cues.
_Avoid_: Caption log, subtitle list, script view

**Caption Overlay**:
Peekturn's clickable subtitle bar rendered over the YouTube video player in place of YouTube's native caption text when captions are active.
_Avoid_: YouTube subtitles, native CC

**Merge Cache**:
The local store of verified sentence-boundary partitions keyed by a cryptographic fingerprint of video, captions, model, endpoint, and merge policy, holding no caption text or credentials.
_Avoid_: Caption cache, transcript storage

### Word Lookup & Pronunciation

**Lookup Popover**:
The single-pass floating explanation card opened beside a clicked word in the caption overlay or transcript.
_Avoid_: Tooltip, modal, drawer, dictionary popup

**Headword**:
The canonical word or shortest fixed expression being explained in the lookup popover, which may expand a clicked word to its enclosing idiom or phrasal verb.
_Avoid_: Clicked token, raw word

**Core Meaning**:
The brief, context-independent definition of the headword written in plain everyday language.
_Avoid_: Full dictionary entry, literal gloss

**Context Strip**:
The concise, borderless left-accented explanation of what the headword means at the exact clicked spot in the video.
_Avoid_: Context card, context box, usage note

**Pronunciation Accent**:
The learner's preferred English spoken variety — American English (`US`) or British English (`UK`) — used for word audio, text-to-speech, and phonetic display.
_Avoid_: Voice region, TTS locale

### Watching Layout & Surfaces

**Focus Mode**:
The distraction-free YouTube watching state that hides surrounding page chrome while keeping the player, optional transcript, and optionally comments.
_Avoid_: Theater mode, zen mode, fullscreen

**Transcript Placement**:
The user's chosen location for the transcript panel on a YouTube watch page: `Right`, `Below`, or `Hidden`.
_Avoid_: Dock position, sidebar toggle

**Toolbar Popup**:
The compact quick-control panel opened from the browser toolbar icon for captions, transcript placement, explanation language, and focus settings.
_Avoid_: Lookup popup, settings dialog

**Settings Page**:
The dedicated extension options page for configuring an optional AI provider, reading language, pronunciation accent, and caption merging.
_Avoid_: Preferences modal, config panel
