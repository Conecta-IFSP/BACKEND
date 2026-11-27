import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Usuario, ProvedorAutenticacao, UsuarioDocument } from '../usuarios/schemas/usuario.schema.js';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto.js';
import { GoogleLoginDto } from './dto/google-login.dto.js';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getModelToken(Usuario.name), useValue: {} },
        { provide: JwtService, useValue: {} },
        { provide: ConfigService, useValue: {} },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});

describe('Login', () => {
  const senha = 'SenhaTeste123';
  let hash: string;

  beforeAll(async () => {
    hash = await bcrypt.hash(senha, 4);
  });

  function preparar(usuario: unknown) {
    const consulta = {
      select: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue(usuario),
    };
    const model = { findOne: vi.fn().mockReturnValue(consulta) };
    const jwt = { signAsync: vi.fn().mockResolvedValue('token-teste') };
    const service = new AuthService(
      model as unknown as Model<UsuarioDocument>,
      jwt as unknown as JwtService,
      {} as ConfigService,
    );
    return { service, model, consulta, jwt };
  }

  it.each([undefined, null, '', 123])('recusa hash ausente ou inválido (%s) sem emitir token', async (senha_hash) => {
    const { service, jwt } = preparar({ ativo: true, senha_hash });
    await expect(service.login({ email: 'teste@example.com', senha })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it.each([undefined, null, '', 123])('recusa senha ausente ou inválida (%s)', async (valor) => {
    const { service, jwt, model } = preparar({ ativo: true, senha_hash: hash });
    await expect(service.login({ email: 'teste@example.com', senha: valor } as LoginDto)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(model.findOne).not.toHaveBeenCalled();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it.each([null, { ativo: false }, { ativo: true, senha_hash: 'hash-invalido' }])('recusa conta inexistente, desativada ou hash malformado', async (usuario) => {
    const { service, jwt } = preparar(usuario);
    await expect(service.login({ email: 'teste@example.com', senha })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('recusa senha incorreta', async () => {
    const { service, jwt } = preparar({ ativo: true, senha_hash: hash });
    await expect(service.login({ email: 'teste@example.com', senha: 'SenhaErrada' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('autentica com bcrypt e não devolve o hash', async () => {
    const { service, model, consulta, jwt } = preparar({
      _id: 'usuario-teste', nome: 'Teste', email: 'teste@example.com',
      tipo: 'USUARIO', tema: 'sistema', ativo: true, senha_hash: hash,
    });
    const resultado = await service.login({ email: ' TESTE@example.com ', senha });
    expect(model.findOne).toHaveBeenCalledWith({ email: 'teste@example.com' });
    expect(consulta.select).toHaveBeenCalledWith('+senha_hash');
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: 'usuario-teste', email: 'teste@example.com', tipo: 'USUARIO' });
    expect(resultado.access_token).toBe('token-teste');
    expect(resultado.usuario).not.toHaveProperty('senha_hash');
  });
});

describe('Login com Google', () => {
  const googlePayload = {
    sub: 'google-sub-123',
    email: 'usuario@google.com',
    email_verified: true,
    name: 'Usuario Google',
    picture: 'https://example.com/avatar.png',
    aud: 'client-id-teste',
    iss: 'https://accounts.google.com',
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  const mockFetch = vi.fn();
  global.fetch = mockFetch;

  function prepararGoogleService(usuario: UsuarioDocument | null, _sobrescreverFetch = true) {
    const model = {
      findOne: vi.fn((query: any) => {
        if (query.google_id) {
          return {
            select: vi.fn().mockReturnThis(),
            exec: vi.fn().mockResolvedValue(usuario && usuario.google_id === query.google_id ? usuario : null),
          };
        }
        if (query.email) {
          return {
            select: vi.fn().mockReturnThis(),
            exec: vi.fn().mockResolvedValue(usuario && usuario.email === query.email ? usuario : null),
          };
        }
        return {
          select: vi.fn().mockReturnThis(),
          exec: vi.fn().mockResolvedValue(null),
        };
      }),
      create: vi.fn().mockResolvedValue(usuario),
    };
    const jwt = { sign: vi.fn().mockReturnValue('jwt-token-google') };
    const config = {
      get: vi.fn((key: string) => key === 'GOOGLE_CLIENT_SECRET' ? 'client-secret-teste' : undefined),
      getOrThrow: vi.fn((key: string) => {
        if (key === 'GOOGLE_CLIENT_ID') return 'client-id-teste';
        if (key === 'GOOGLE_CLIENT_SECRET') return 'client-secret-teste';
        return undefined;
      }),
    };
    const service = new AuthService(
      model as unknown as Model<UsuarioDocument>,
      jwt as unknown as JwtService,
      config as unknown as ConfigService,
    );
    return { service, model, jwt, config };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockReset();
  });

  it('recusa código ausente ou inválido', async () => {
    const { service } = prepararGoogleService(null);
    await expect(service.loginComGoogle({ code: '', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa redirect_uri ausente', async () => {
    const { service } = prepararGoogleService(null);
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: '' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa quando Google não retorna ID Token', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'token' }) });
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa ID Token com audience inválida', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...googlePayload, aud: 'outro-client-id' }) });
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa ID Token com emissor inválido', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...googlePayload, iss: 'https://invalido.com' }) });
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa ID Token expirado', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...googlePayload, exp: Math.floor(Date.now() / 1000) - 3600 }) });
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa quando e-mail do Google não está verificado', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...googlePayload, email_verified: false }) });
    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('cria novo usuário quando google_id não existe e e-mail não está cadastrado', async () => {
    const novoUsuario = {
      _id: 'novo-usuario-id',
      nome: googlePayload.name,
      email: googlePayload.email,
      google_id: googlePayload.sub,
      avatar_url: googlePayload.picture,
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.GOOGLE,
      senha_hash: undefined,
      tipo: 'USUARIO',
      tema: 'sistema',
      ativo: true,
      save: vi.fn().mockResolvedValue(true),
    };
    const { service, model, jwt } = prepararGoogleService(null); // Pass null so findOne returns null
    model.create.mockResolvedValue(novoUsuario);

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => googlePayload });

    const resultado = await service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto);

    expect(model.findOne).toHaveBeenCalledWith({ google_id: googlePayload.sub });
    expect(model.findOne).toHaveBeenCalledWith({ email: googlePayload.email });
    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({
      nome: googlePayload.name,
      email: googlePayload.email,
      google_id: googlePayload.sub,
      avatar_url: googlePayload.picture,
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.GOOGLE,
      senha_hash: undefined,
    }));
    expect(jwt.sign).toHaveBeenCalledWith({ sub: 'novo-usuario-id', email: googlePayload.email, tipo: 'USUARIO' });
    expect(resultado.access_token).toBe('jwt-token-google');
  });

  it('loga usuário existente pelo google_id', async () => {
    const usuarioExistente = {
      _id: 'usuario-existente',
      nome: 'Nome Antigo',
      email: googlePayload.email,
      google_id: googlePayload.sub,
      avatar_url: 'https://antigo.com/avatar.png',
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.GOOGLE,
      tipo: 'USUARIO',
      tema: 'sistema',
      ativo: true,
      save: vi.fn().mockResolvedValue(true),
    };
    const { service, model, jwt } = prepararGoogleService(usuarioExistente as any);
    model.create.mockResolvedValue(usuarioExistente);

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => googlePayload });

    const resultado = await service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto);

    expect(model.findOne).toHaveBeenCalledWith({ google_id: googlePayload.sub });
    expect(model.create).not.toHaveBeenCalled();
    expect(usuarioExistente.nome).toBe(googlePayload.name);
    expect(usuarioExistente.avatar_url).toBe(googlePayload.picture);
    expect(jwt.sign).toHaveBeenCalled();
    expect(resultado.access_token).toBe('jwt-token-google');
  });

  it('vincula google_id a conta local existente pelo e-mail', async () => {
    const usuarioLocal = {
      _id: 'usuario-local',
      nome: 'Usuario Local',
      email: googlePayload.email,
      google_id: undefined,
      avatar_url: undefined,
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.LOCAL,
      senha_hash: 'hash-local',
      tipo: 'USUARIO',
      tema: 'sistema',
      ativo: true,
      save: vi.fn().mockResolvedValue(true),
    };
    const { service, model, jwt } = prepararGoogleService(usuarioLocal as any);
    model.create.mockResolvedValue(usuarioLocal);

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => googlePayload });

    const resultado = await service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto);

    expect(model.findOne).toHaveBeenCalledWith({ google_id: googlePayload.sub });
    expect(model.findOne).toHaveBeenCalledWith({ email: googlePayload.email });
    expect(model.create).not.toHaveBeenCalled();
    expect(usuarioLocal.google_id).toBe(googlePayload.sub);
    expect(usuarioLocal.provedor_autenticacao).toBe(ProvedorAutenticacao.AMBOS);
    expect(usuarioLocal.nome).toBe(googlePayload.name);
    expect(usuarioLocal.avatar_url).toBe(googlePayload.picture);
    expect(jwt.sign).toHaveBeenCalled();
    expect(resultado.access_token).toBe('jwt-token-google');
  });

  it('recusa vincular Google a conta local de outro usuário com mesmo e-mail mas google_id diferente', async () => {
    const usuarioOutroGoogle = {
      _id: 'usuario-outro',
      nome: 'Outro Usuario',
      email: googlePayload.email,
      google_id: 'outro-google-sub',
      avatar_url: undefined,
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.GOOGLE,
      tipo: 'USUARIO',
      tema: 'sistema',
      ativo: true,
      save: vi.fn().mockResolvedValue(true),
    };
    const { service, model } = prepararGoogleService(usuarioOutroGoogle as any);
    model.create.mockResolvedValue(usuarioOutroGoogle);

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => googlePayload });

    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa login Google para conta desativada', async () => {
    const usuarioDesativado = {
      _id: 'usuario-desativado',
      nome: 'Usuario',
      email: googlePayload.email,
      google_id: googlePayload.sub,
      email_verificado: true,
      provedor_autenticacao: ProvedorAutenticacao.GOOGLE,
      ativo: false,
    };
    const { service } = prepararGoogleService(usuarioDesativado);

    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id_token: 'id-token' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => googlePayload });

    await expect(service.loginComGoogle({ code: 'code-valido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa quando troca de código falha no Google', async () => {
    const { service } = prepararGoogleService(null);
    mockFetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error_description: 'Invalid code' }) });
    await expect(service.loginComGoogle({ code: 'code-invalido', redirect_uri: 'http://localhost' } as GoogleLoginDto))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('E-mails assíncronos', () => {
  function preparar(sendMail: ReturnType<typeof vi.fn>) {
    const usuario = { _id: 'u1', nome: 'Ana', email: 'ana@teste.local', email_verificado: false, save: vi.fn() };
    const model = {
      findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(usuario) })),
      findOne: vi.fn((filtro: { ativo?: boolean }) => ({ exec: vi.fn().mockResolvedValue(filtro.ativo ? usuario : null) })),
      deleteOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) })),
    };
    const service = new AuthService(
      model as unknown as Model<UsuarioDocument>,
      {} as JwtService,
      { get: vi.fn() } as unknown as ConfigService,
    );
    Object.assign(service, { transportador: { sendMail } });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    return { service, model };
  }

  it('responde sem esperar o envio do e-mail terminar', async () => {
    const sendMail = vi.fn(() => new Promise(() => undefined));
    const { service } = preparar(sendMail);
    await expect(service.solicitarRecuperacao({ email: 'ana@teste.local' })).resolves.toHaveProperty('mensagem');
    await expect(service.solicitarAlteracaoEmail('u1', 'nova@teste.local')).resolves.toHaveProperty('mensagem');
    await expect(service.enviarCodigoVerificacao('u1')).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(3);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: 'ana@teste.local', from: expect.any(String) }));
  });

  it('descarta o cadastro não confirmado quando o e-mail de confirmação falha', async () => {
    const sendMail = vi.fn().mockRejectedValue(new Error('SMTP indisponível'));
    const { service, model } = preparar(sendMail);
    await expect(service.enviarCodigoVerificacao('u1')).resolves.toBeUndefined();
    await vi.waitFor(() => expect(model.deleteOne).toHaveBeenCalledWith({ _id: 'u1', email_verificado: false }));
    await expect(service.solicitarRecuperacao({ email: 'ana@teste.local' })).resolves.toHaveProperty('mensagem');
    await new Promise((pronto) => setImmediate(pronto));
    expect(model.deleteOne).toHaveBeenCalledTimes(1);
  });
});
