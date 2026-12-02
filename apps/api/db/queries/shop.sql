-- name: ListActiveOutlets :many
SELECT id, name, is_hq, status
FROM outlets
WHERE status = 'ACTIVE'
ORDER BY is_hq DESC, name ASC;
