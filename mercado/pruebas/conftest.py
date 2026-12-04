"""Configuración común de las pruebas de Mercado (pytest)."""
import sys
import zipfile
from pathlib import Path

import pytest

MERCADO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(MERCADO))
MUESTRAS = MERCADO / 'muestras'
CAPTURA = '2026-12-04T10:00:00-04:00'


@pytest.fixture
def muestras():
    return MUESTRAS


@pytest.fixture
def zip_sipen(tmp_path):
    z = tmp_path / 'sipen.zip'
    with zipfile.ZipFile(z, 'w') as f:
        for i, n in enumerate(['sipen_resumen_c.xlsx', 'sipen_resumen_b.xlsx', 'sipen_resumen_a.xlsx']):
            f.write(MUESTRAS / n, f'resumenes-estadisticos-2026_2026_1{i}_{1000 + i}.xlsx')
    return z


@pytest.fixture
def zip_adosafi(tmp_path):
    z = tmp_path / 'adosafi.zip'
    with zipfile.ZipFile(z, 'w') as f:
        for n, a in [('adosafi_ene2026.pdf', 'Boletin-Ene-2026.pdf'), ('adosafi_jul2026.pdf', 'Boletin-Jul-2026-1.pdf'),
                     ('adosafi_ago2026.pdf', 'Boletin-Agosto-2026-VF.pdf'), ('adosafi_sep2026.pdf', 'Boletin-Sep-2026.pdf')]:
            f.write(MUESTRAS / n, a)
    return z
