UPDATE messages
SET analysis = jsonb_set(analysis, '{intent}', to_jsonb(mapping.key))
FROM (VALUES ('Dokument','document'), ('Vertrag','contract'),
             ('Frist','deadline'), ('Netzanschluss','grid'),
             ('Status','status'), ('Information','information'),
             ('Anfrage','request')) AS mapping(label,key)
WHERE analysis->>'intent'=mapping.label;
UPDATE actions SET kind = CASE WHEN kind='Follow-up' THEN 'follow_up' ELSE 'reply' END;
ALTER TABLE actions ADD CONSTRAINT action_kind CHECK(kind IN ('reply','follow_up'));
