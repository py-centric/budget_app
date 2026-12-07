import 'package:equatable/equatable.dart';

enum EmploymentType {
  fullTime('full_time'),
  partTime('part_time'),
  contractor('contractor');

  final String storageKey;
  const EmploymentType(this.storageKey);

  static EmploymentType fromStorage(String value) {
    return EmploymentType.values.firstWhere(
      (e) => e.storageKey == value,
      orElse: () => EmploymentType.fullTime,
    );
  }
}

enum PayBasis { salaried, hourly }

enum EmployeeStatus {
  active('active'),
  onLeave('on_leave'),
  terminated('terminated');

  final String storageKey;
  const EmployeeStatus(this.storageKey);

  static EmployeeStatus fromStorage(String value) {
    return EmployeeStatus.values.firstWhere(
      (s) => s.storageKey == value,
      orElse: () => EmployeeStatus.active,
    );
  }
}

enum PayrollTaxSchedule {
  zaSars('za_sars', 'SARS PAYE + UIF/SDL'),
  ukHmrc('uk_hmrc', 'HMRC PAYE + Class 1 NI'),
  usFederal('us_federal', 'US Federal + FICA');

  final String storageKey;
  final String label;
  const PayrollTaxSchedule(this.storageKey, this.label);

  static PayrollTaxSchedule fromStorage(String value) {
    return PayrollTaxSchedule.values.firstWhere(
      (s) => s.storageKey == value,
      orElse: () => PayrollTaxSchedule.zaSars,
    );
  }
}

class Employee extends Equatable {
  final String id;
  final String employeeCode;
  final String fullName;
  final String roleTitle;
  final String department;
  final String email;
  final EmploymentType employmentType;
  final PayBasis payBasis;
  final int baseRateCents;
  final double standardHoursPerMonth;
  final PayrollTaxSchedule taxSchedule;
  final String? taxReferenceNumber;
  final double pensionContributionPct;
  final int medicalDeductionCents;
  final int defaultAllowanceCents;
  final String bankName;
  final String bankAccountLast4;
  final String paymentMethod;
  final DateTime startDate;
  final EmployeeStatus status;

  const Employee({
    required this.id,
    required this.employeeCode,
    required this.fullName,
    required this.roleTitle,
    required this.department,
    required this.email,
    required this.employmentType,
    required this.payBasis,
    required this.baseRateCents,
    this.standardHoursPerMonth = 160,
    this.taxSchedule = PayrollTaxSchedule.zaSars,
    this.taxReferenceNumber,
    this.pensionContributionPct = 0,
    this.medicalDeductionCents = 0,
    this.defaultAllowanceCents = 0,
    this.bankName = '',
    this.bankAccountLast4 = '',
    this.paymentMethod = 'ACH / EFT',
    required this.startDate,
    this.status = EmployeeStatus.active,
  });

  factory Employee.fromMap(Map<String, dynamic> map) {
    return Employee(
      id: map['id'] as String,
      employeeCode: map['employee_code'] as String,
      fullName: map['full_name'] as String,
      roleTitle: map['role_title'] as String,
      department: map['department'] as String,
      email: map['email'] as String,
      employmentType: EmploymentType.fromStorage(
        map['employment_type'] as String,
      ),
      payBasis: map['pay_basis'] == 'hourly'
          ? PayBasis.hourly
          : PayBasis.salaried,
      baseRateCents: map['base_rate_cents'] as int,
      standardHoursPerMonth: (map['standard_hours_per_month'] as num? ?? 160)
          .toDouble(),
      taxSchedule: PayrollTaxSchedule.fromStorage(
        map['tax_schedule'] as String? ?? 'za_sars',
      ),
      taxReferenceNumber: map['tax_reference_number'] as String?,
      pensionContributionPct: (map['pension_contribution_pct'] as num? ?? 0)
          .toDouble(),
      medicalDeductionCents: map['medical_deduction_cents'] as int? ?? 0,
      defaultAllowanceCents: map['default_allowance_cents'] as int? ?? 0,
      bankName: map['bank_name'] as String? ?? '',
      bankAccountLast4: map['bank_account_last4'] as String? ?? '',
      paymentMethod: map['payment_method'] as String? ?? 'ACH / EFT',
      startDate: DateTime.parse(map['start_date'] as String),
      status: EmployeeStatus.fromStorage(map['status'] as String? ?? 'active'),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'employee_code': employeeCode,
      'full_name': fullName,
      'role_title': roleTitle,
      'department': department,
      'email': email,
      'employment_type': employmentType.storageKey,
      'pay_basis': payBasis.name,
      'base_rate_cents': baseRateCents,
      'standard_hours_per_month': standardHoursPerMonth,
      'tax_schedule': taxSchedule.storageKey,
      'tax_reference_number': taxReferenceNumber,
      'pension_contribution_pct': pensionContributionPct,
      'medical_deduction_cents': medicalDeductionCents,
      'default_allowance_cents': defaultAllowanceCents,
      'bank_name': bankName,
      'bank_account_last4': bankAccountLast4,
      'payment_method': paymentMethod,
      'start_date': startDate.toIso8601String().substring(0, 10),
      'status': status.storageKey,
    };
  }

  @override
  List<Object?> get props => [
    id,
    employeeCode,
    fullName,
    roleTitle,
    department,
    email,
    employmentType,
    payBasis,
    baseRateCents,
    standardHoursPerMonth,
    taxSchedule,
    taxReferenceNumber,
    pensionContributionPct,
    medicalDeductionCents,
    defaultAllowanceCents,
    bankName,
    bankAccountLast4,
    paymentMethod,
    startDate,
    status,
  ];
}
