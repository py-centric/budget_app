import 'package:equatable/equatable.dart';
import 'package:budget_app/core/utils/money_units.dart';
import 'build_safe_csv.dart';

class XeroBankLine extends Equatable {
  final DateTime date;
  final int amountCents;
  final String payee;
  final String description;
  final String reference;
  final String chequeNumber;

  const XeroBankLine({
    required this.date,
    required this.amountCents,
    required this.payee,
    required this.description,
    this.reference = '',
    this.chequeNumber = '',
  });

  @override
  List<Object?> get props => [
    date,
    amountCents,
    payee,
    description,
    reference,
    chequeNumber,
  ];
}

class XeroSalesInvoiceLine extends Equatable {
  final String contactName;
  final String invoiceNumber;
  final DateTime invoiceDate;
  final DateTime dueDate;
  final String description;
  final double quantity;
  final int unitAmountCents;
  final String accountCode;
  final String taxType;
  final String currency;

  const XeroSalesInvoiceLine({
    required this.contactName,
    required this.invoiceNumber,
    required this.invoiceDate,
    required this.dueDate,
    required this.description,
    required this.quantity,
    required this.unitAmountCents,
    this.accountCode = '200',
    this.taxType = 'Tax on Sales',
    this.currency = 'USD',
  });

  @override
  List<Object?> get props => [
    contactName,
    invoiceNumber,
    invoiceDate,
    dueDate,
    description,
    quantity,
    unitAmountCents,
    accountCode,
    taxType,
    currency,
  ];
}

/// Offline Xero accounting CSV exporter for bank statements and sales invoices.
class ExportXeroCsv {
  const ExportXeroCsv();

  String exportBankStatement({required List<XeroBankLine> entries}) {
    return BuildSafeCsv.encode(
      headers: const [
        '*Date',
        '*Amount',
        'Payee',
        'Description',
        'Reference',
        'Cheque Number',
      ],
      rows: entries
          .map(
            (e) => [
              e.date.toIso8601String().substring(0, 10),
              MoneyUnits.fromCents(e.amountCents).toStringAsFixed(2),
              e.payee,
              e.description,
              e.reference,
              e.chequeNumber,
            ],
          )
          .toList(),
    );
  }

  String exportSalesInvoices({required List<XeroSalesInvoiceLine> lines}) {
    return BuildSafeCsv.encode(
      headers: const [
        '*ContactName',
        '*InvoiceNumber',
        '*InvoiceDate',
        '*DueDate',
        '*Description',
        '*Quantity',
        '*UnitAmount',
        '*AccountCode',
        '*TaxType',
        'Currency',
      ],
      rows: lines
          .map(
            (l) => [
              l.contactName,
              l.invoiceNumber,
              l.invoiceDate.toIso8601String().substring(0, 10),
              l.dueDate.toIso8601String().substring(0, 10),
              l.description,
              l.quantity.toString(),
              MoneyUnits.fromCents(l.unitAmountCents).toStringAsFixed(2),
              l.accountCode,
              l.taxType,
              l.currency,
            ],
          )
          .toList(),
    );
  }
}
