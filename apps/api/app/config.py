from collections.abc import Callable

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DB_PASSWORD = "tutor"  # development only; production refuses to start on it


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    postgres_user: str = "tutor"
    postgres_password: str = DEFAULT_DB_PASSWORD
    postgres_db: str = "yourtutor"
    postgres_host: str = "127.0.0.1"  # not "localhost": ::1 can stall 30 s per connection
    postgres_port: int = 5432
    # env: DATABASE_URL. One address for the database, as a host such as Neon hands it out. Used
    # ONLY when APP_ENV=production (a laptop's old .env line must never point dev, tests or
    # migrations at a real database); it then replaces the five POSTGRES_* parts. It holds the
    # password: keep it in the host's secret settings.
    database_url: str = ""
    redis_url: str = "redis://localhost:6379/0"
    allow_draft_content: bool = False
    # env: SERVE_TIER_A_UNREVIEWED. Serve calculation-checked (Tier A) original items that have no
    # human approval yet. Off until the owner switches it on; production does not force it.
    serve_tier_a_unreviewed: bool = False
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    otp_from_email: str = "noreply@localhost"
    otp_ttl_seconds: int = 600
    otp_request_limit_email: int = 3
    otp_request_limit_ip: int = 10
    otp_verify_limit_email: int = 5  # kept for old env files; verifies are now limited per IP
    otp_verify_limit_ip: int = 10  # wrong codes per IP per rate window (not per email)
    otp_verify_free_failures_ip: int = 5  # wrong codes from one IP before the delay starts
    otp_verify_max_delay_seconds: int = 300
    otp_challenge_max_attempts: int = 5  # wrong tries on one code before that code dies
    rate_window_seconds: int = 900
    # env: PHONE_SIGNIN_ENABLED. Phone number + one-time code as a sign-in route. Off until an SMS
    # vendor is set (SMS_PROVIDER); the `console` and `fake` providers never send anything.
    phone_signin_enabled: bool = False
    sms_provider: str = "console"  # env: SMS_PROVIDER: console (default), fake, or vendor
    # env: PHONE_DEFAULT_CALLING_CODE, digits only, no "+". A number typed without "+" gets this
    # prefix; empty means a number must be typed with its country code.
    phone_default_calling_code: str = ""
    # env: CHILD_PROFILES_ENABLED. A child starts a limited-mode profile; a guardian approves it by
    # a link sent to the contact the child gave. Off until the owner has chosen to launch it.
    child_profiles_enabled: bool = False
    # env: ROLE_AGREEMENTS_REQUIRED. When on, a teacher's class views and join codes refuse (403
    # agreement_required) until the teacher has accepted the teacher terms. The web app asks for
    # every role's agreement at sign-up whatever this says; this makes the server enforce it too.
    role_agreements_required: bool = False
    approval_ttl_seconds: int = 604_800  # a guardian approval link lives 7 days
    approval_send_limit_contact: int = 3  # links to one guardian contact per rate window
    pin_max_attempts: int = 5
    guest_start_limit_ip: int = 20  # guest starts per IP per rate window
    pin_lockout_seconds: int = 900
    pin_hash_iterations: int = 80_000
    session_ttl_seconds: int = 86_400
    # env: REVIEWER_SESSION_TTL_SECONDS. An invited reviewer stays signed in this long (7 days), so
    # a teacher is not asked for a new code every day. Reviewers see content only, no learner data.
    reviewer_session_ttl_seconds: int = 604_800
    token_pepper: str = "dev-only-change-me"
    test_database_url: str = ""
    reviewer_allowlist: str = ""
    # env: REVIEWER_DESK_ENABLED. Off: the content-review API behaves as it always has. On: blind
    # review, append-only decision history with severity, reason, per-question answers and time,
    # the invited `reviewer` role with suspend, and the reviewer pay export.
    reviewer_desk_enabled: bool = False
    # env: REVIEWERS_ONLY. On: this API serves only sign-in basics and the reviewer desk; every
    # other route answers 404, and the production start guard skips the three learner-safety
    # checks (SMTP_HOST, LLM_DAILY_CAP, HELPLINES) because no learner can reach the API. Needs
    # REVIEWER_DESK_ENABLED. Off (default): nothing changes.
    reviewers_only: bool = False
    # env: REVIEWER_DAILY_CAP_SECONDS. The most active review time per reviewer per day (UTC) the
    # desk shows as "time today" (3.5 hours). It is shown, not enforced.
    reviewer_daily_cap_seconds: int = 12_600
    # env: REVIEWER_TERMS_CONTACT. Who a reviewer asks to see, correct or delete their details;
    # shown in the reviewer terms. Set a real contact before inviting reviewers.
    reviewer_terms_contact: str = "the Brownie team"
    # env: REVIEWER_SIGNIN_CODE_TTL_SECONDS. Life of an admin-issued reviewer sign-in code.
    reviewer_signin_code_ttl_seconds: int = 900
    # env: REVIEW_RATE_PER_DECISION_INR. Pay per paid decision (approve, fix, reject) in the
    # reviewer pay statement; a `rate` query parameter overrides it for one request.
    review_rate_per_decision_inr: int = 30
    # env: REVIEW_MONTHLY_CAP_INR. The most one reviewer is paid per calendar month in the
    # statement.
    review_monthly_cap_inr: int = 4000
    # env: REVIEW_SNAPSHOT_ENABLED / REVIEW_SNAPSHOT_PATH. Use the build-time content snapshot for
    # the review routes (on by default; it only applies when it matches the content folder, or the
    # folder is absent). An empty path means the committed file next to `content_review`.
    review_snapshot_enabled: bool = True
    review_snapshot_path: str = ""
    # env: REVIEW_TEMPLATE_APPROVAL_ENABLED. Needs the desk on. Off: items are approved one by one
    # (two reviewers each). On: a reviewer approves a question type (template) by approving its few
    # deterministic sample questions; records and queue only, nothing served changes.
    review_template_approval_enabled: bool = False
    # env: REVIEW_TEMPLATE_APPROVALS_REQUIRED. Reviewers who must approve a template's samples.
    review_template_approvals_required: int = 1
    # env: REVIEW_TEMPLATE_DOUBLE_REVIEW_PREFIXES. Template ids starting with one of these (comma
    # separated, matched at a dot boundary) need two reviewers: they state laws or facts.
    review_template_double_review_prefixes: str = "TPL2.PHY,TPL2.CHEM,TPL2.BIO,TPL2.HEALTH"
    # env: REVIEW_TEMPLATE_DOUBLE_REVIEW_PERCENT. Share (0-100) of the other templates that also
    # need two reviewers, picked by a hash of the template hash (same answer every time).
    review_template_double_review_percent: int = 15
    otel_enabled: bool = False
    pilot_onboarding: bool = False
    pilot_key: str = "dev-pilot"
    e2e_mini_content: bool = False
    research_module: bool = False  # env: RESEARCH_MODULE=true
    # env: LOOP_B_ENABLED=true. Off by default: it writes a shadow trait profile per learner, which
    # needs the consent and legal decisions in the master plan (OPEN-16) before it is switched on.
    loop_b_enabled: bool = False
    # env: VIDEO_WAKE_FILE. A file the API touches when it queues a video job, so an idle worker
    # on the same machine can skip polling the database (see app/video_jobs/wake.py). Empty: poll.
    video_wake_file: str = ""
    # env: VIDEO_WORKER_IDLE_POLL_SECONDS. How long an idle worker waits before asking the database.
    # Set it above 300 together with VIDEO_WAKE_FILE so a free hosted database can go to sleep.
    video_worker_idle_poll_seconds: float = 5.0
    # env: VIDEO_CAPTIONS_SIDECAR=true. Ask the engine for captions as a separate WebVTT file
    # (captions.vtt) instead of burning them into the picture, so the student can switch them off.
    # Off by default: turn it on only once the engine supports the `captions: "sidecar"` option.
    video_captions_sidecar: bool = False
    # Spending limits for an open API (see app/budget.py). 0 turns a limit off.
    llm_daily_cap: int = 0  # env: LLM_DAILY_CAP
    llm_daily_cap_per_student: int = 0  # env: LLM_DAILY_CAP_PER_STUDENT (guests count as learners)
    # env: VIDEO_JOBS_ENABLED=false pauses new video jobs (503, before any model call) for a host
    # with no video worker; existing jobs and finished videos are still served.
    video_jobs_enabled: bool = True
    video_queue_max: int = 0  # env: VIDEO_QUEUE_MAX
    video_jobs_per_day: int = 0  # env: VIDEO_JOBS_PER_DAY (signed-in learner)
    video_jobs_per_day_guest: int = 0  # env: VIDEO_JOBS_PER_DAY_GUEST
    # env: AUTO_MIGRATE=true. Run `alembic upgrade head` when the API starts (handy in compose).
    auto_migrate: bool = False
    # env: CONFIDENCE_RULES=true. Lets a right answer the learner called a guess count as neither
    # evidence nor a miss. Off by default until pilot data shows children's "unsure" is meaningful.
    confidence_rules: bool = False
    # env: REASON_FIRST_ENABLED=true. Weighs every cause of a wrong answer (not one label), offers
    # other kinds of help, and logs which help was chosen and how the next answer went. Stored as
    # counts-only fields on the learner's own events. Off by default; the demo bundle turns it on.
    reason_first_enabled: bool = False
    # env: PILOT_EXPORT_SALT. Keys the pilot export pseudonyms; empty: the export refuses to run.
    pilot_export_salt: str = ""
    # env: LEARNER_PROFILE_ENABLED. Off: nothing is written or read and the table stays empty.
    # Needs counsel's view (DPDP s.9, behavioural monitoring of under-18s) before production.
    learner_profile_enabled: bool = False
    # "Help improve Brownie": an adult may choose to send anonymous practice outcomes (no id, no
    # text). Off until the owner turns it on; never available to a learner not recorded as an adult.
    improve_events_enabled: bool = False
    # Per-scope switches (env: SCOPE_<NAME>_ENABLED). Scopes that exist today default to on, which
    # is their current behaviour; the three new scopes default to off. A new scope cannot be granted
    # while its switch is off. All consent wording is a draft until the owner approves it.
    scope_teacher_share_enabled: bool = True
    scope_research_enabled: bool = True
    scope_ai_processing_enabled: bool = True
    scope_math_check_enabled: bool = False
    scope_photo_check_enabled: bool = False
    scope_ai_help_typed_enabled: bool = False
    # --- practice loop, slice 1 (own block) ---
    # env: STEP_CHECK_ENABLED=true. POST /practice/check-steps checks a student's written lines
    # for one equation. Off by default; it also needs the math_check scope, like /doubt/solve.
    step_check_enabled: bool = False
    # env: MISTAKE_NOTEBOOK_ENABLED=true. A wrong first answer is kept (ids and times only)
    # and comes back after 2, 6 and 15 days (config/notebook.yaml). Off by default: nothing is
    # written or served.
    mistake_notebook_enabled: bool = False
    # --- end practice loop block ---
    # env: PROFILE_ENC_KEYS. `id:base64key,...` newest first (32-byte keys). Empty with the flag on:
    # the store refuses to write. Never logged.
    profile_enc_keys: str = ""
    # env: ADULT_LEARNERS_ASSUMED. Unset means "assume adults in development, never in production".
    # For now every learner is treated as 18 or older, which lets a teacher or manager see
    # anonymous group results. It is a stand-in for a real age gate: production refuses to start
    # with it switched on (DEV_ONLY_FLAGS) and, unset, does not assume it, so the gate cannot be
    # forgotten.
    adult_learners_assumed: bool | None = None
    jurisdiction_profile: str = "default_strict"  # env: JURISDICTION_PROFILE
    dev_tools: bool = False  # env: DEV_TOOLS (needs ALLOW_DRAFT_CONTENT too)
    next_public_dev_tools: bool = False  # env: NEXT_PUBLIC_DEV_TOOLS (web flag; checked here too)
    dev_fake_model: bool = False  # env: DEV_FAKE_MODEL; local walks only; production refuses it
    app_env: str = "development"  # env: APP_ENV; "production" blocks authoring tools
    public_web_url: str = "http://localhost:3000/guardian"  # env: PUBLIC_WEB_URL (report links)
    rate_limit_enabled: bool = True  # env: RATE_LIMIT_ENABLED (config/limits.yaml)
    ask_enabled: bool = False  # env: ASK_ENABLED; Study Mode Ask is off until turned on
    ask_guests_enabled: bool = False  # env: ASK_GUESTS_ENABLED; guests never get Ask by default
    explain_enabled: bool = False  # env: EXPLAIN_ENABLED; off until turned on
    explain_guests_enabled: bool = False  # env: EXPLAIN_GUESTS_ENABLED; guests hold no AI consent
    # env: EXPLAIN_ANSWER_ENABLED=true. POST /explain/answer: Claude answers a Class 9-12 maths or
    # science question the device cannot (ADR 0006). Needs EXPLAIN_ENABLED too. Off by default.
    explain_answer_enabled: bool = False
    # env: ANSWER_SECOND_SOLVE. A numeric answer is shown only when a second model call, which never
    # sees the first reply, gets the same values (ADR 0006). Counts on the app's daily cap only.
    answer_second_solve: bool = True
    # env: ANSWER_SCOPE_GRADES. The classes the answer lane covers (the same for every learner).
    answer_scope_grades: str = "9,10,11,12"
    # env: ANSWER_SCOPE_PRECHECK=true. Refuse a question before any model call when no chapter of
    # those classes shares a word with it. Off by default: that word table is noisy (it matches
    # "why is the sky blue" in one class only and misses "why do we sweat"), so by default the
    # model's own `in_scope` flag decides, at the price of one counted call for an off-topic one.
    answer_scope_precheck: bool = False
    explain_scene_enabled: bool = (
        False  # env: EXPLAIN_SCENE_ENABLED; model-drawn scenes need this and EXPLAIN_ENABLED
    )
    # env: EXPLAIN_SCENE_CACHE_DAYS; how long a saved, shared scene is served (0 = the 24 h memory
    # cache only). Every read re-checks the scene; an entry failing today's limits is dropped.
    explain_scene_cache_days: int = 90
    explain_signing_key: str = ""  # env: EXPLAIN_SIGNING_KEY; signs video sources (random if empty)
    voice_enabled: bool = False  # env: VOICE_ENABLED; the web mic is off until voice input exists
    story_voice: str = "kokoro"  # env: STORY_VOICE; kokoro (default, af_heart) or piper
    # --- Dynamic explainer stories (code-built, no live model) -----------------------------------
    # env: STORY_TEMPLATES_ENABLED=true. A maths question that matches a template family (linear
    # equation, quadratic, sign flip, number line, circle, Pythagoras) becomes a story built by
    # code from checked numbers, with no model call. Off by default: today's model-backed story.
    story_templates_enabled: bool = False
    # env: EXPLAIN_VIDEO_STYLE=animated. Sent to the engine as options.style on story jobs.
    # Unset (default): no style is sent, so the engine keeps its own default (technical).
    explain_video_style: str = ""
    # --- end: dynamic explainer stories -----------------------------------------------------------
    llm_model_fast: str = ""  # env: LLM_MODEL_FAST (hints, encouragement)
    llm_model_strong: str = ""  # env: LLM_MODEL_STRONG (explain-back grading, explanations)
    anthropic_api_key: str = ""  # env: ANTHROPIC_API_KEY; no key means no LLM calls
    # env: LLM_REVIEW_SAMPLE_RATE, the share of AI replies whose text is stored for human review.
    # Unset: 100% in development, 0% in production (reply text can repeat the learner's words), so
    # production stores reply text only when someone sets a rate on purpose. See review_sample_rate.
    llm_review_sample_rate: float | None = None
    # --- made-to-order speech (Sarvam Bulbul) for unrecorded lines; off until key + budget set
    sarvam_api_key: str = ""  # env: SARVAM_API_KEY; never logged, never sent to the page
    voice_monthly_budget_inr: float = 0  # env: VOICE_MONTHLY_BUDGET_INR; 0 = off
    voice_inr_per_10k_chars: float = 30  # env: VOICE_INR_PER_10K_CHARS; vendor list price
    voice_model: str = "bulbul:v4-flash"  # env: VOICE_MODEL; the companion voices need this model
    voice_speaker: str = "shubh_enhi_companion"  # env: VOICE_SPEAKER; male, English and Hindi
    voice_speaker_female: str = "roopa_hi_companion"  # env: VOICE_SPEAKER_FEMALE; the female choice
    voice_temperature: float = 0.3  # env: VOICE_TEMPERATURE; lower = steadier from line to line
    voice_debug: bool = (
        False  # env: VOICE_DEBUG; a local log of voice events, never text; never in production
    )
    voice_data_dir: str = "~/.yourtutor/voice"  # env: VOICE_DATA_DIR; spend file + sentence cache
    cors_extra_origins: str = ""  # env: CORS_EXTRA_ORIGINS, comma separated (LAN preview)
    trusted_proxies: str = (
        ""  # env: TRUSTED_PROXIES, addresses or CIDR ranges; empty ignores X-Forwarded-For
    )
    engine_dir: str = "../EduVideoEngine"  # env: ENGINE_DIR
    # env: ENGINE_JOBS_DIR; when set (Docker), overrides host path in result_path
    engine_jobs_dir: str = ""
    # env: VIDEO_PUBLIC_BASE_URL, for example https://videos.example.com/jobs. When set (https
    # only), the API sends the owner to <base>/<job folder>/lesson.mp4 instead of reading the file
    # from its own disk, so finished videos can live in object storage behind a CDN. The bucket
    # must allow CORS GET from the web origin. Captions and result.json are still read from the
    # API's own disk.
    video_public_base_url: str = ""
    video_job_timeout_seconds: int = 600  # env: VIDEO_JOB_TIMEOUT_SECONDS


# Switches that are for local development only: with APP_ENV=production none may be on.
PRODUCTION = "production"
DEV_ONLY_FLAGS = (
    "allow_draft_content",
    "research_module",
    "dev_tools",
    "next_public_dev_tools",
    "dev_fake_model",  # a canned stand-in for Claude: never in production
    "adult_learners_assumed",  # until there is an age gate, production must not assume adults
)


def review_sample_rate(current: Settings) -> float:
    """The share of AI replies kept for review: the explicit setting, else 0 in production."""
    if current.llm_review_sample_rate is not None:
        return current.llm_review_sample_rate
    return 0.0 if current.app_env.strip().lower() == PRODUCTION else 1.0


def production_flag_errors(current: Settings) -> list[str]:
    """Dev-only switches that are on although APP_ENV says production (empty list: fine)."""
    if current.app_env.strip().lower() != PRODUCTION:
        return []
    return [name.upper() for name in DEV_ONLY_FLAGS if getattr(current, name)]


def production_secret_errors(current: Settings) -> list[str]:
    """Secrets that still hold their development default although APP_ENV says production."""
    if current.app_env.strip().lower() != PRODUCTION:
        return []
    if current.database_url.strip():  # in production one full address replaces the five parts
        return []
    return ["POSTGRES_PASSWORD"] if current.postgres_password == DEFAULT_DB_PASSWORD else []


MIN_SECRET_LENGTH = 32
ANTHROPIC_PREFIX = "anthropic/"
DEFAULT_TOKEN_PEPPER = "dev-only-change-me"
DEFAULT_PILOT_KEY = "dev-pilot"
_LOCAL_HOSTS = ("localhost", "127.0.0.1", "[::1]", "0.0.0.0")  # noqa: S104


def llm_route_enabled(current: Settings) -> bool:
    """An AI route is on when Ask or Explain is switched on (guests flags only matter with them)."""
    return current.ask_enabled or current.explain_enabled


def has_llm_key(current: Settings) -> bool:
    """Claude is the only provider: a key is set when ANTHROPIC_API_KEY is."""
    return bool(current.anthropic_api_key)


def reviewers_only_errors(current: Settings) -> list[str]:
    """REVIEWERS_ONLY without the reviewer desk is a misconfiguration: no route would work."""
    if current.reviewers_only and not current.reviewer_desk_enabled:
        return ["REVIEWERS_ONLY is on but REVIEWER_DESK_ENABLED is off (no review routes exist)"]
    return []


def production_config_errors(
    current: Settings, unverified_helplines: Callable[[], list[str]] | None = None
) -> list[str]:
    """Unsafe production settings, one message per problem (empty list: fine).

    `unverified_helplines` is injected so this module does not import app.safety. The lead wires
    app.safety.unverified_helplines here once stream A has merged it.
    """
    if current.app_env.strip().lower() != PRODUCTION:
        return []
    errors: list[str] = []
    pepper = current.token_pepper
    if pepper == DEFAULT_TOKEN_PEPPER or len(pepper) < MIN_SECRET_LENGTH:
        errors.append("TOKEN_PEPPER (default or shorter than 32 characters)")
    if current.pilot_onboarding and (
        current.pilot_key == DEFAULT_PILOT_KEY or len(current.pilot_key) < MIN_SECRET_LENGTH
    ):
        errors.append("PILOT_KEY (default or shorter than 32 characters while PILOT_ONBOARDING)")
    learner_safety = not current.reviewers_only  # no learner route exists in reviewers-only mode
    if learner_safety and not current.smtp_host.strip():
        errors.append("SMTP_HOST (empty: sign-in codes cannot be sent)")
    if current.phone_signin_enabled and current.sms_provider.strip().lower() in {"console", "fake"}:
        errors.append("SMS_PROVIDER (console or fake while PHONE_SIGNIN_ENABLED: nothing is sent)")
    if current.child_profiles_enabled and any(
        host in current.public_web_url.lower() for host in _LOCAL_HOSTS
    ):
        errors.append("PUBLIC_WEB_URL (localhost while CHILD_PROFILES_ENABLED: links go nowhere)")
    if llm_route_enabled(current) and not has_llm_key(current):
        errors.append("ANTHROPIC_API_KEY (no LLM key while ASK_ENABLED or EXPLAIN_ENABLED is on)")
    for env_name, model in (
        ("LLM_MODEL_FAST", current.llm_model_fast),
        ("LLM_MODEL_STRONG", current.llm_model_strong),
    ):
        if model.strip() and not model.strip().startswith(ANTHROPIC_PREFIX):
            errors.append(f"{env_name} (Claude is the only provider: name it anthropic/<model>)")
    if learner_safety and llm_route_enabled(current) and current.llm_daily_cap <= 0:
        errors.append("LLM_DAILY_CAP (0 turns the daily model limit off while an AI route is on)")
    if learner_safety and llm_route_enabled(current) and current.llm_daily_cap_per_student <= 0:
        errors.append(
            "LLM_DAILY_CAP_PER_STUDENT (0 sets no per-learner limit while an AI route is on)"
        )
    if current.learner_profile_enabled and not current.profile_enc_keys.strip():
        errors.append(
            "PROFILE_ENC_KEYS (empty while LEARNER_PROFILE_ENABLED: nothing can be sealed)"
        )
    for origin in current.cors_extra_origins.split(","):
        if any(host in origin.strip().lower() for host in _LOCAL_HOSTS):
            errors.append("CORS_EXTRA_ORIGINS (contains a localhost origin)")
            break
    if learner_safety and unverified_helplines is not None:
        pending = unverified_helplines()
        if pending:
            errors.append("HELPLINES (unverified: " + ", ".join(pending) + ")")
    return errors


settings = Settings()


def adults_assumed(current: Settings | None = None) -> bool:
    """Whether learners count as adults for now: yes in development, not by default in prod."""
    chosen = current or settings
    if chosen.adult_learners_assumed is not None:
        return chosen.adult_learners_assumed
    return chosen.app_env.strip().lower() != PRODUCTION


def key_for_model(model: str) -> str:
    """The API key for a model name. Only "anthropic/<model>" names have one; any other name
    (no prefix, or another provider) gets "" and so reads as "no key"."""
    return settings.anthropic_api_key if model.startswith(ANTHROPIC_PREFIX) else ""
