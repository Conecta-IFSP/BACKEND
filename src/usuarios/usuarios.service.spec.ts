import { Test, TestingModule } from '@nestjs/testing';
import { UsuariosService } from './usuarios.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { Usuario, type UsuarioDocument } from './schemas/usuario.schema.js';

describe('UsuariosService', () => {
  let service: UsuariosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuariosService,
        { provide: getModelToken(Usuario.name), useValue: {} },
      ],
    }).compile();

    service = module.get<UsuariosService>(UsuariosService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});

describe('Troca de senha', () => {
  it('registra o horário da troca para encerrar as sessões abertas', async () => {
    const usuario: Record<string, any> = { senha_hash: await bcrypt.hash('SenhaAtual1', 4), save: vi.fn() };
    const model = { findById: vi.fn(() => ({ select: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue(usuario) })) };
    const service = new UsuariosService(model as unknown as Model<UsuarioDocument>);
    const antes = Date.now();
    await service.alterarSenha('507f1f77bcf86cd799439011', { senha_atual: 'SenhaAtual1', nova_senha: 'SenhaNova12' });
    expect(usuario.senha_alterada_em.getTime()).toBeGreaterThanOrEqual(antes);
    expect(usuario.save).toHaveBeenCalled();
  });
});
