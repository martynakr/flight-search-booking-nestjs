import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Response } from 'express';
import { ServiceValidationError } from '../errors/service-validation.error';
import { NotFoundError } from '../errors/not-found.error';
import { BusinessRuleError } from '../errors/business-rule.error';
import { ConflictError } from '../errors/conflict.error';

@Catch(ServiceValidationError, NotFoundError, BusinessRuleError, ConflictError)
export class DomainErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainErrorFilter.name);

  catch(error: Error, host: ArgumentsHost) {
    const httpException = this.toHttpException(error);

    this.logger.warn(error.message);

    host
      .switchToHttp()
      .getResponse<Response>()
      .status(httpException.getStatus())
      .json(httpException.getResponse());
  }

  private toHttpException(error: Error): HttpException {
    if (error instanceof NotFoundError) {
      return new NotFoundException(error.message);
    }
    if (error instanceof BusinessRuleError) {
      return new UnprocessableEntityException(error.message);
    }
    if (error instanceof ConflictError) {
      return new ConflictException({
        statusCode: 409,
        error: error.code,
        message: error.message,
        ...error.details,
      });
    }
    return new BadRequestException(error.message);
  }
}
