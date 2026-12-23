-- Grade de quadro 46 a 63 para bikes Road, Speed e Triathlon/Triatlo.
INSERT INTO public.tamanho_grades (slug, nome, ordem)
VALUES ('bike_road_cm', 'Bike road/speed/triatlo (46–63)', 35)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.tamanho_grade_itens (grade_id, valor, ordem)
SELECT g.id, v.valor, v.ordem
FROM public.tamanho_grades g
JOIN (
  VALUES
    ('46', 10),
    ('47', 20),
    ('48', 30),
    ('49', 40),
    ('50', 50),
    ('51', 60),
    ('52', 70),
    ('53', 80),
    ('54', 90),
    ('55', 100),
    ('56', 110),
    ('57', 120),
    ('58', 130),
    ('59', 140),
    ('60', 150),
    ('61', 160),
    ('62', 170),
    ('63', 180)
) AS v(valor, ordem) ON true
WHERE g.slug = 'bike_road_cm'
ON CONFLICT (grade_id, valor) DO NOTHING;
