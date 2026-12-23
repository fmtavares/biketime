-- Grade em polegadas para bikes MTB: 15, 17, 19, 21 e 23.
INSERT INTO public.tamanho_grades (slug, nome, ordem)
VALUES ('bike_polegada', 'Bike MTB (polegadas)', 32)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.tamanho_grade_itens (grade_id, valor, ordem)
SELECT g.id, v.valor, v.ordem
FROM public.tamanho_grades g
JOIN (
  VALUES
    ('15', 10),
    ('17', 20),
    ('19', 30),
    ('21', 40),
    ('23', 50)
) AS v(valor, ordem) ON true
WHERE g.slug = 'bike_polegada'
ON CONFLICT (grade_id, valor) DO NOTHING;
