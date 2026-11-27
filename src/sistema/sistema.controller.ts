import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard, type RequisicaoAutenticada } from '../auth/jwt-auth.guard.js';
import { AdminSistemaGuard } from '../auth/admin-sistema.guard.js';
import { ResetarSistemaDto } from './dto/resetar-sistema.dto.js';
import { SistemaService } from './sistema.service.js';
import { ResetSistemaDto } from './dto/reset-sistema.dto.js';

@UseGuards(JwtAuthGuard, AdminSistemaGuard)
@Controller('sistema')
export class SistemaController {
  constructor(private readonly sistemaService: SistemaService) {}

  @Get('status')
  status() {
    return this.sistemaService.status();
  }

  @Get('sobre')
  sobre() {
    return this.sistemaService.sobre();
  }

  @Get('relatorios')
  relatorios() {
    return this.sistemaService.relatorios();
  }

  @Post('reset')
  reset(@Req() requisicao: RequisicaoAutenticada, @Body() dto: ResetarSistemaDto) {
    return this.sistemaService.reset(requisicao.usuario.sub, dto.senha);
  }

  @Post('popular-teste')
  popularDadosDeTeste() {
    return this.sistemaService.popularDadosDeTeste();
  }
}
