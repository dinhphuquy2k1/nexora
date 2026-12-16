CREATE TABLE public.user_filter_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  feature_key VARCHAR(16) NOT NULL,
  name VARCHAR(100) NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  configuration JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT user_filter_preferences_user_id_fkey FOREIGN KEY (user_id)
    REFERENCES public.users(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT chk_filter_preference_feature CHECK (feature_key = 'retail'),
  -- Match the ECMAScript trim characters used by the Preference name policy.
  CONSTRAINT chk_filter_preference_name CHECK (
    name <> '' AND name = btrim(
      name,
      U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'
    )
  ),
  CONSTRAINT chk_filter_preference_version CHECK (schema_version > 0),
  CONSTRAINT chk_filter_preference_revision CHECK (revision > 0),
  CONSTRAINT chk_filter_preference_timestamps CHECK (
    isfinite(created_at) AND isfinite(updated_at) AND updated_at >= created_at
  ),
  CONSTRAINT chk_filter_preference_configuration CHECK (jsonb_typeof(configuration) = 'object')
);

CREATE INDEX idx_filter_preferences_owner_feature_updated
  ON public.user_filter_preferences (user_id, feature_key, updated_at DESC, id DESC);
