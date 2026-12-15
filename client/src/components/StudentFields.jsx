import { useApp } from '../context/AppContext';
import { choices, GENDER, YEARS } from '../utils/labels';
import { Field, Suggest } from './Fields';

// The personal and college fields shared by registration and the profile page.
export function PersonalFields({ control }) {
  return (
    <>
      <Field control={control} name="fullName" label="Full name" required autoComplete="name" />
      <Field control={control} name="mobile" label="Mobile number" type="tel" required autoComplete="tel-national" />
      <Field control={control} name="gender" label="Gender" required choices={choices(GENDER)} />
      <Field control={control} name="dateOfBirth" label="Date of birth" type="date" required autoComplete="bday" />
    </>
  );
}
export function StudyFields({ control }) {
  const { options } = useApp();
  return (
    <>
      <Suggest control={control} name="college" label="College or university" required options={options.colleges} />
      <Field control={control} name="course" label="Course" required />
      <Field control={control} name="branch" label="Branch (optional)" />
      <Field control={control} name="academicYear" label="Year (optional)" emptyLabel="Not selected" choices={YEARS.map((y) => ({ value: y, label: y }))} />
      <Suggest control={control} name="city" label="Current city" required options={options.cities.map((c) => c.name)} />
    </>
  );
}
