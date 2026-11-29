import type { VinculoViagem } from '../lib/descoberta';
/**
 * Associação editorial por slug. Preencher somente após confirmar que o álbum
 * e a lembrança pertencem à viagem. Não exige mudança nas tabelas existentes.
 * Exemplo: { post: 'slug-do-relato', albuns: ['slug-do-album'], trofeus: ['slug-da-peca'] }
 * Slugs não publicados são ignorados; nenhum rascunho é exposto.
 */
export const vinculosViagens: VinculoViagem[] = [];
