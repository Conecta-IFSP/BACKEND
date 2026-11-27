import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Connection, Model } from 'mongoose';
import { SistemaService } from './sistema.service.js';
import { ResetSistemaDto } from './dto/reset-sistema.dto.js';

describe('Reset do sistema', () => {
  it.each([undefined, '', 'resetar', 'RESET', ' RESETAR'])('recusa a confirmação %s', async (confirmacao) => {
    const erros = await validate(plainToInstance(ResetSistemaDto, { confirmacao }));
    expect(erros).toHaveLength(1);
    expect(Object.values(erros[0].constraints ?? {})).toContain('Digite RESETAR para confirmar o reset');
  });

  it('aceita RESETAR', async () => {
    expect(await validate(plainToInstance(ResetSistemaDto, { confirmacao: 'RESETAR' }))).toHaveLength(0);
  });

  it('apaga também as notificações e mantém os administradores do sistema', async () => {
    const modelo = () => ({ deleteMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({}) })) });
    const [usuarios, organizacoes, comissoes, reunioes] = [modelo(), modelo(), modelo(), modelo()];
    const colecoes: Record<string, { deleteMany: ReturnType<typeof vi.fn> }> = {};
    const conexao = {
      db: {
        collection: vi.fn((nome: string) => (colecoes[nome] ??= { deleteMany: vi.fn().mockResolvedValue({}) })),
      },
    };
    const service = new SistemaService(
      usuarios as unknown as Model<never>,
      organizacoes as unknown as Model<never>,
      comissoes as unknown as Model<never>,
      reunioes as unknown as Model<never>,
      conexao as unknown as Connection,
    );
    await expect(service.reset()).resolves.toMatchObject({ status: 'sistema_resetado' });
    expect(usuarios.deleteMany).toHaveBeenCalledWith({ tipo: { $ne: 'ADMIN_SISTEMA' } });
    expect(Object.keys(colecoes).sort()).toEqual(['anexos.chunks', 'anexos.files', 'contadores', 'notificacoes']);
    expect(colecoes.notificacoes.deleteMany).toHaveBeenCalledWith({});
  });
});
