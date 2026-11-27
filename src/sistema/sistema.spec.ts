import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as bcrypt from 'bcrypt';
import type { Connection, Model } from 'mongoose';
import { SistemaService } from './sistema.service.js';
import { ResetarSistemaDto } from './dto/resetar-sistema.dto.js';

describe('Reset do sistema', () => {
  it.each([
    [{ senha: 'x', confirmacao: 'reset' }, 'Digite RESET para confirmar'],
    [{ senha: 'x' }, 'Digite RESET para confirmar'],
    [{ confirmacao: 'RESET' }, 'Informe a senha do administrador'],
  ])('recusa %o', async (corpo, mensagem) => {
    const erros = await validate(plainToInstance(ResetarSistemaDto, corpo));
    expect(erros.flatMap((erro) => Object.values(erro.constraints ?? {}))).toContain(mensagem);
  });

  it('aceita a senha com a palavra RESET', async () => {
    expect(await validate(plainToInstance(ResetarSistemaDto, { senha: 'x', confirmacao: 'RESET' }))).toHaveLength(0);
  });

  async function preparar() {
    const hash = await bcrypt.hash('SenhaAdmin@1', 4);
    const modelo = () => ({ deleteMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({}) })) });
    const usuarios = Object.assign(modelo(), {
      findById: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue({ senha_hash: hash }),
      })),
    });
    const [organizacoes, comissoes, reunioes] = [modelo(), modelo(), modelo()];
    const colecoes: Record<string, { deleteMany: ReturnType<typeof vi.fn> }> = {};
    const conexao = {
      db: { collection: vi.fn((nome: string) => (colecoes[nome] ??= { deleteMany: vi.fn().mockResolvedValue({}) })) },
    };
    const service = new SistemaService(
      usuarios as unknown as Model<never>,
      organizacoes as unknown as Model<never>,
      comissoes as unknown as Model<never>,
      reunioes as unknown as Model<never>,
      conexao as unknown as Connection,
    );
    return { service, usuarios, colecoes };
  }

  it('recusa a senha errada sem apagar nada', async () => {
    const { service, usuarios, colecoes } = await preparar();
    await expect(service.reset('507f1f77bcf86cd799439011', 'errada')).rejects.toBeInstanceOf(BadRequestException);
    expect(usuarios.deleteMany).not.toHaveBeenCalled();
    expect(Object.keys(colecoes)).toHaveLength(0);
  });

  it('com a senha certa apaga também as notificações e mantém os administradores', async () => {
    const { service, usuarios, colecoes } = await preparar();
    await expect(service.reset('507f1f77bcf86cd799439011', 'SenhaAdmin@1')).resolves.toMatchObject({ status: 'sistema_resetado' });
    expect(usuarios.deleteMany).toHaveBeenCalledWith({ tipo: { $ne: 'ADMIN_SISTEMA' } });
    expect(colecoes.notificacoes.deleteMany).toHaveBeenCalledWith({});
  });
});
