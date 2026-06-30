class ResponseFormatter {
  static success(res, message, data = null, statusCode = 200) {
    return res.status(statusCode).json({
      success: true,
      message,
      data
    });
  }

  static error(res, message, errors = [], statusCode = 500) {
    const response = {
      success: false,
      message
    };
    if (errors && errors.length > 0) {
      response.errors = errors;
    }
    return res.status(statusCode).json(response);
  }
}

module.exports = ResponseFormatter;
