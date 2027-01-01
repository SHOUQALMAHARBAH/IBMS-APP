-- CLOSING, FIRST MESSAGE, ITEM 8 (owner decision 252 item 2) — one search above every screen.
-- A name is found however it was typed: with or without its marks, whichever form of alef, ta marbuta or final
-- ya, and with the digits of either keyboard. For finding only, never for telling whether two names are one.
CREATE FUNCTION search_fold(value TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT regexp_replace(
    translate(
      regexp_replace(lower(value), '[' || U&'\064B' || '-' || U&'\0652' || U&'\0670' || U&'\0640' || ']', '', 'g'),
      U&'\0622\0623\0625\0671\0629\0649\0660\0661\0662\0663\0664\0665\0666\0667\0668\0669',
      U&'\0627\0627\0627\0627\0647\064A' || '0123456789'
    ), '\s+', ' ', 'g')
$$;
