import { AllExceptionsFilter } from './http-exception.filter';
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';

function createHostMock(
  url: string,
  statusSpy: jest.Mock,
  jsonSpy: jest.Mock,
): ArgumentsHost {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ url }),
      getResponse: () => ({
        status: statusSpy.mockReturnValue({ json: jsonSpy }),
      }),
    }),
  } as unknown as ArgumentsHost;
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('formats HttpException', () => {
    const statusSpy = jest.fn();
    const jsonSpy = jest.fn();
    const host = createHostMock('/test', statusSpy, jsonSpy);
    const ex = new HttpException('Bad', HttpStatus.BAD_REQUEST);
    filter.catch(ex, host);
    expect(statusSpy).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonSpy).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, path: '/test' }),
    );
  });

  it('formats generic error', () => {
    const statusSpy = jest.fn();
    const jsonSpy = jest.fn();
    const host = createHostMock('/x', statusSpy, jsonSpy);
    filter.catch(new Error('oops'), host);
    expect(statusSpy).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(jsonSpy).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500, path: '/x' }),
    );
  });
});
